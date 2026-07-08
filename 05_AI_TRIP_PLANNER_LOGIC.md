# EazeCharge — AI Trip Planner Logic
## Step-by-Step LLM Pipeline Pseudocode

---

## Overview

The AI Trip Planner is a LangChain Agent powered by GPT-4o / Claude 3.5 Sonnet with:
- RAG over live charger data (pgvector)
- 5 custom tools: route, range, chargers, POIs, weather
- Streaming SSE output
- Stateful conversation (multi-turn)

---

## Pipeline Architecture

```
User Input (text/voice)
    ↓
[Step 1] Input Preprocessing & Voice Transcription
    ↓
[Step 2] Intent Classification
    ↓
[Step 3] Entity Extraction
    ↓
[Step 4] Context Assembly (vehicle + location + history)
    ↓
[Step 5] LangChain Agent Execution (multi-tool)
    ├── Tool A: get_route()
    ├── Tool B: get_weather()
    ├── Tool C: calculate_range()
    ├── Tool D: search_chargers_along_route()
    └── Tool E: get_pois_and_restaurants()
    ↓
[Step 6] Itinerary Assembly & Validation
    ↓
[Step 7] Streaming Response Generation
    ↓
[Step 8] Client Rendering (rich cards + embedded map)
```

---

## Step 1: Input Preprocessing

```python
async def preprocess_input(request: TripPlanRequest) -> str:
    """
    Handle voice or text input, normalize for LLM.
    """
    if request.voice_audio_url:
        # Transcribe via Whisper API
        transcription = await openai_client.audio.transcriptions.create(
            model="whisper-1",
            file=await fetch_audio(request.voice_audio_url),
            language="hi" if detect_hindi(request.voice_audio_url) else "en"
        )
        user_text = transcription.text
    else:
        user_text = request.message
    
    # Sanitize: strip HTML, limit to 1000 chars
    user_text = sanitize(user_text)[:1000]
    
    return user_text
```

---

## Step 2: Intent Classification

```python
INTENT_TYPES = [
    "trip_planning",         # "I want to drive from X to Y"
    "charger_search",        # "Find chargers near me"
    "charger_detail",        # "Tell me about this charger"
    "route_follow_up",       # "Skip the restaurant suggestion"
    "emergency",             # "I'm stranded, low battery"
    "general_ev_query",      # "What connector does Tata Nexon use?"
    "session_status",        # "How long until my car is charged?"
]

async def classify_intent(user_text: str, conversation_history: list) -> dict:
    """
    Fine-tuned classifier (or GPT-4o with structured output) to determine intent.
    Uses conversation history for context.
    """
    response = await openai_client.chat.completions.create(
        model="gpt-4o",
        response_format={"type": "json_object"},
        messages=[
            {"role": "system", "content": INTENT_SYSTEM_PROMPT},
            *conversation_history[-4:],  # last 4 turns for context
            {"role": "user", "content": user_text}
        ]
    )
    
    result = json.loads(response.choices[0].message.content)
    # Returns: {"intent": "trip_planning", "confidence": 0.97}
    
    return result
```

---

## Step 3: Entity Extraction

```python
async def extract_entities(user_text: str, user_context: UserContext) -> TripEntities:
    """
    Extract structured entities from natural language input.
    Falls back to user profile for vehicle if not mentioned.
    """
    
    extraction_prompt = f"""
    Extract trip planning entities from: "{user_text}"
    
    User's registered vehicles: {user_context.vehicles}
    User's current location: {user_context.current_location}
    
    Return JSON:
    {{
        "origin": {{"name": str, "lat": float|null, "lng": float|null}},
        "destination": {{"name": str, "lat": float|null, "lng": float|null}},
        "vehicle_make": str|null,
        "vehicle_model": str|null,
        "battery_pct": int|null,   // e.g., 65 from "65% charge"
        "departure_time": str|null, // ISO 8601 or null
        "preferences": {{
            "prefer_fast_chargers": bool,
            "avoid_toll_roads": bool,
            "min_charge_at_destination_pct": int|null,
            "max_detour_km": int|null
        }},
        "follow_up_modifiers": str[]  // e.g., ["skip_restaurants", "faster_charger"]
    }}
    """
    
    response = await openai_client.chat.completions.create(
        model="gpt-4o",
        response_format={"type": "json_object"},
        messages=[{"role": "user", "content": extraction_prompt}]
    )
    
    entities = TripEntities(**json.loads(response.choices[0].message.content))
    
    # Geocode if lat/lng not extracted
    if not entities.origin.lat:
        entities.origin = await geocode(entities.origin.name)
    if not entities.destination.lat:
        entities.destination = await geocode(entities.destination.name)
    
    # Resolve vehicle from user profile if not explicitly mentioned
    if not entities.vehicle_model:
        entities.vehicle = user_context.primary_vehicle
    else:
        entities.vehicle = await lookup_vehicle_specs(
            entities.vehicle_make, entities.vehicle_model
        )
    
    return entities
```

---

## Step 4: Context Assembly

```python
async def assemble_context(entities: TripEntities, user_context: UserContext) -> AgentContext:
    """
    Prepare all context the LangChain agent will need.
    """
    return AgentContext(
        vehicle=entities.vehicle,
        battery_pct=entities.battery_pct or user_context.current_soc or 80,
        origin=entities.origin,
        destination=entities.destination,
        departure_time=entities.departure_time or datetime.now(),
        preferences=entities.preferences,
        # RAG: fetch relevant charger summaries for the corridor
        rag_context=await fetch_rag_context(entities.origin, entities.destination),
        user_id=user_context.user_id,
        conversation_id=user_context.conversation_id,
    )
```

---

## Step 5: LangChain Agent with Custom Tools

```python
from langchain.agents import AgentExecutor, create_openai_tools_agent
from langchain_core.tools import tool

# ── TOOL A: get_route ─────────────────────────────────────────────────────────
@tool
async def get_route(origin_lat: float, origin_lng: float, 
                    dest_lat: float, dest_lng: float,
                    avoid_tolls: bool = False) -> RouteResult:
    """
    Fetch driving route from OLA Maps / Google Maps Directions API.
    Returns: distance_km, duration_min, polyline, elevation_profile, waypoints_every_20km
    """
    response = await ola_maps_client.directions(
        origin=(origin_lat, origin_lng),
        destination=(dest_lat, dest_lng),
        alternatives=False,
        avoid="tolls" if avoid_tolls else None
    )
    
    route = response["routes"][0]
    
    return RouteResult(
        distance_km=route["legs"][0]["distance"]["value"] / 1000,
        duration_min=route["legs"][0]["duration"]["value"] / 60,
        polyline=route["overview_polyline"]["points"],
        waypoints=extract_waypoints_every_n_km(route, n=20),  # sampling points
        elevation_profile=await fetch_elevation(route["overview_polyline"]["points"]),
        is_highway_dominant=route["legs"][0]["distance"]["value"] > 50000
    )

# ── TOOL B: get_weather ───────────────────────────────────────────────────────
@tool
async def get_weather(lat: float, lng: float) -> WeatherData:
    """
    Fetch current temperature and conditions for range adjustment.
    Cold (<15°C) and hot (>40°C) reduce EV range by 10-25%.
    """
    response = await weather_client.current(lat=lat, lng=lng)
    return WeatherData(
        temp_celsius=response["main"]["temp"],
        humidity=response["main"]["humidity"],
        condition=response["weather"][0]["main"]
    )

# ── TOOL C: calculate_range ───────────────────────────────────────────────────
@tool
async def calculate_range(vehicle_model: str, battery_kwh: float, battery_pct: int,
                           weather: WeatherData, is_highway: bool,
                           elevation_change_m: float) -> RangeResult:
    """
    ML model + physics-based range calculation accounting for:
    - Battery capacity at current SOC
    - Temperature degradation factor
    - Highway vs city efficiency
    - Elevation energy cost
    Returns: realistic_range_km, efficiency_wh_per_km, safe_range_km (80% of realistic)
    """
    
    # Lookup vehicle consumption curve
    vehicle_specs = await vehicle_db.get(vehicle_model)
    base_efficiency = vehicle_specs.wh_per_km_highway if is_highway else vehicle_specs.wh_per_km_city
    
    # Temperature adjustment factor (Arrhenius-based approximation)
    temp = weather.temp_celsius
    if temp < 15:
        temp_factor = 1.0 - (15 - temp) * 0.015  # ~1.5% degradation per degree below 15
    elif temp > 40:
        temp_factor = 1.0 - (temp - 40) * 0.01   # ~1.0% degradation per degree above 40
    else:
        temp_factor = 1.0
    
    # Elevation factor: +1 Wh/km per 10m ascent (net elevation change)
    elevation_factor = 1.0 + (max(0, elevation_change_m) / 1000) * 0.1
    
    adjusted_efficiency = base_efficiency * elevation_factor / temp_factor
    
    # Usable energy at current SOC (SOC 20% → 100% is "usable")
    # Leave 15% reserve (don't plan to arrive below 15%)
    usable_energy_wh = battery_kwh * 1000 * (battery_pct - 15) / 100
    
    realistic_range_km = usable_energy_wh / adjusted_efficiency
    safe_range_km = realistic_range_km * 0.85  # 15% safety buffer
    
    return RangeResult(
        realistic_range_km=realistic_range_km,
        safe_range_km=safe_range_km,
        efficiency_wh_per_km=adjusted_efficiency,
        temp_impact_pct=(1.0 - temp_factor) * 100
    )

# ── TOOL D: search_chargers_along_route ───────────────────────────────────────
@tool
async def search_chargers_along_route(
    route_polyline: str,
    corridor_km: float = 5,
    vehicle_connector_types: list[str] = None,
    min_volt_score: float = 60,
    min_power_kw: float = 0,
    limit_per_waypoint: int = 3
) -> list[ChargerResult]:
    """
    Find chargers within corridor of route.
    Queries PostGIS with ST_DWithin on buffered polyline.
    Returns scored + ranked chargers by: availability > volt_score > distance_from_route
    """
    
    # Convert polyline to PostGIS geometry
    route_geom = polyline_to_postgis(route_polyline)
    
    chargers = await db.query("""
        SELECT c.*, 
            ST_Distance(c.location::geography, $1::geography) as dist_from_route_m
        FROM chargers c
        WHERE ST_DWithin(c.location::geography, 
                         ST_Buffer($1::geography, $2), 0)
        AND c.volt_score >= $3
        AND c.deleted_at IS NULL
        AND ($4::text[] IS NULL OR c.connectors @> ANY($4::jsonb[]))
        ORDER BY 
            CASE WHEN c.status = 'available' THEN 0 ELSE 1 END,
            c.volt_score DESC,
            dist_from_route_m ASC
        LIMIT $5
    """, route_geom, corridor_km * 1000, min_volt_score, 
         vehicle_connector_types, limit_per_waypoint * 20)
    
    # Add degraded charger warnings
    for charger in chargers:
        if charger.volt_score < 60:
            charger.warning = f"⚠️ Low VoltScore ({charger.volt_score:.0f}/100) — may be unreliable"
    
    return chargers

# ── TOOL E: get_pois_and_restaurants ─────────────────────────────────────────
@tool
async def get_pois_and_restaurants(
    lat: float, lng: float, 
    charge_duration_min: int,
    include_restaurants: bool = True,
    include_attractions: bool = True
) -> POIResult:
    """
    Fetch POIs and restaurants near a charging stop.
    Uses Google Places API / Zomato API.
    """
    
    results = POIResult()
    
    if include_restaurants:
        # Restaurant search: 2km radius, rating ≥ 4.0
        restaurants = await google_places.nearby_search(
            location=(lat, lng),
            radius=2000,
            type="restaurant",
            min_rating=4.0
        )
        results.restaurants = [
            Restaurant(
                name=r["name"],
                rating=r["rating"],
                cuisine=r.get("cuisine_type", ""),
                distance_m=haversine(lat, lng, r["lat"], r["lng"]),
                price_level=r.get("price_level"),
                open_now=r.get("opening_hours", {}).get("open_now", True),
                photo_url=r.get("photo_url"),
                maps_url=f"https://maps.google.com/?place_id={r['place_id']}"
            )
            for r in restaurants[:5]
        ]
    
    if include_attractions:
        # POI search: 5km radius
        attractions = await google_places.nearby_search(
            location=(lat, lng),
            radius=5000,
            types=["tourist_attraction", "amusement_park", "temple", 
                   "park", "shopping_mall", "museum", "movie_theater"]
        )
        results.attractions = [
            Attraction(
                name=a["name"],
                type=a["types"][0],
                rating=a.get("rating"),
                distance_m=haversine(lat, lng, a["lat"], a["lng"]),
                time_needed_min=estimate_visit_time(a["types"][0])
            )
            for a in attractions[:5]
        ]
    
    # Filter: only recommend things that fit in the charge window
    max_visit_time = charge_duration_min * 0.9  # 90% of charging time
    results.attractions = [
        a for a in results.attractions 
        if a.time_needed_min <= max_visit_time
    ]
    
    return results

# ── LANGCHAIN AGENT SETUP ─────────────────────────────────────────────────────
def create_trip_planner_agent(context: AgentContext):
    
    tools = [get_route, get_weather, calculate_range, 
             search_chargers_along_route, get_pois_and_restaurants]
    
    system_prompt = f"""
    You are EazeCharge AI, India's smartest EV trip planner. You are helpful, concise, and 
    use local knowledge (dhaba vs restaurant, chai stops, temple timings).
    
    Current context:
    - Vehicle: {context.vehicle.make} {context.vehicle.model} 
      ({context.vehicle.battery_kwh} kWh, range {context.vehicle.max_range_km}km)
    - Current battery: {context.battery_pct}%
    - Connector types: {context.vehicle.connector_types}
    - Departure: {context.departure_time}
    
    Trip planning rules:
    1. NEVER recommend a charger with VoltScore < 35 unless it's the ONLY option within range
    2. Always flag chargers with VoltScore < 60 with a warning
    3. Plan stops so the vehicle arrives at each charger with ≥15% battery remaining
    4. Prefer fast chargers (>50kW) for highway trips
    5. Include wait time estimate if charger is occupied
    6. Surface nearby food/attractions that fit within the charging window
    7. Show cost estimate for each charging stop in INR
    8. Always show CO₂ saved vs equivalent petrol journey
    
    Respond with structured itinerary data AND natural language explanation.
    Be conversational — handle follow-ups like "what if I skip that stop?" naturally.
    """
    
    prompt = ChatPromptTemplate.from_messages([
        ("system", system_prompt),
        MessagesPlaceholder("chat_history"),
        ("human", "{input}"),
        MessagesPlaceholder("agent_scratchpad"),
    ])
    
    llm = ChatOpenAI(model="gpt-4o", temperature=0, streaming=True)
    
    agent = create_openai_tools_agent(llm, tools, prompt)
    
    return AgentExecutor(
        agent=agent,
        tools=tools,
        verbose=True,
        max_iterations=8,  # prevent infinite loops
        early_stopping_method="force"
    )
```

---

## Step 6: Itinerary Assembly & Validation

```python
async def assemble_itinerary(agent_output: dict, entities: TripEntities) -> TripItinerary:
    """
    Parse agent output into structured itinerary.
    Validate feasibility (range math checks out).
    """
    
    raw_stops = extract_stops_from_agent_output(agent_output)
    
    validated_stops = []
    current_battery = entities.battery_pct
    
    for i, stop in enumerate(raw_stops):
        # Validate: can we reach this stop?
        segment_distance = stop.distance_from_prev_km
        required_battery = (segment_distance / entities.vehicle.max_range_km) * 100
        
        if current_battery - required_battery < 15:  # 15% safety reserve
            # Re-plan: find earlier charger
            stop = await find_earlier_charger(stop, current_battery, entities.vehicle)
            if not stop:
                raise InfeasibleRouteError(
                    f"Cannot reach stop {i+1} with {current_battery}% battery. "
                    f"Segment requires {required_battery:.0f}%, only {current_battery}% available."
                )
        
        # Calculate SOC at arrival and departure
        soc_arrive = current_battery - required_battery
        
        # How much to charge? To 80% SOC (faster, avoids taper) unless last stop before destination
        is_final_stop = (i == len(raw_stops) - 1)
        target_soc = 90 if is_final_stop else 80
        
        charge_kwh = (target_soc - soc_arrive) / 100 * entities.vehicle.battery_kwh
        charge_duration_min = (charge_kwh / stop.charger.max_power_kw) * 60
        charge_cost_inr = charge_kwh * stop.charger.price_per_kwh
        
        validated_stops.append(ItineraryStop(
            order=i+1,
            charger=stop.charger,
            segment_distance_km=segment_distance,
            soc_arrive=round(soc_arrive),
            soc_depart=target_soc,
            charge_duration_min=round(charge_duration_min),
            charge_cost_inr=round(charge_cost_inr, 2),
            pois=stop.pois,
            restaurants=stop.restaurants,
            warning=stop.charger.warning if hasattr(stop.charger, 'warning') else None
        ))
        
        current_battery = target_soc
    
    # Total trip stats
    total_kwh = sum(s.soc_depart - s.soc_arrive for s in validated_stops) / 100 * entities.vehicle.battery_kwh
    co2_saved_kg = total_kwh * 0.82  # ICE equivalent: 0.82 kg CO2 per kWh equivalent
    
    return TripItinerary(
        origin=entities.origin,
        destination=entities.destination,
        total_distance_km=entities.route.distance_km,
        total_duration_min=entities.route.duration_min,
        stops=validated_stops,
        total_charge_cost_inr=sum(s.charge_cost_inr for s in validated_stops),
        total_charge_time_min=sum(s.charge_duration_min for s in validated_stops),
        co2_saved_kg=round(co2_saved_kg, 2),
        map_data=build_map_data(entities.origin, entities.destination, validated_stops)
    )
```

---

## Step 7: Streaming Response

```python
async def stream_trip_response(
    agent_executor: AgentExecutor,
    user_input: str,
    conversation_history: list,
    response: StreamingResponse
):
    """
    Stream AI response via Server-Sent Events.
    Sends: text chunks + structured data events.
    """
    
    async for event in agent_executor.astream_events(
        {"input": user_input, "chat_history": conversation_history},
        version="v2"
    ):
        kind = event["event"]
        
        if kind == "on_chat_model_stream":
            # Text delta — stream to client
            content = event["data"]["chunk"].content
            if content:
                await response.write(f"data: {json.dumps({'type': 'text_delta', 'content': content})}\n\n")
        
        elif kind == "on_tool_start":
            # Notify client which tool is running (UX feedback)
            tool_name = event["name"]
            tool_messages = {
                "get_route": "🗺️ Calculating route...",
                "calculate_range": "🔋 Estimating your range...",
                "search_chargers_along_route": "⚡ Finding best chargers...",
                "get_pois_and_restaurants": "🍽️ Looking up nearby food & attractions...",
                "get_weather": "🌤️ Checking weather conditions..."
            }
            message = tool_messages.get(tool_name, f"Running {tool_name}...")
            await response.write(f"data: {json.dumps({'type': 'tool_use', 'message': message})}\n\n")
        
        elif kind == "on_tool_end":
            if event["name"] == "search_chargers_along_route":
                # Send intermediate charger results for map preview
                chargers = event["data"]["output"]
                await response.write(f"data: {json.dumps({'type': 'chargers_preview', 'chargers': chargers})}\n\n")
    
    # Final structured itinerary
    itinerary = await assemble_itinerary(...)
    await response.write(f"data: {json.dumps({'type': 'itinerary', 'data': itinerary.dict()})}\n\n")
    await response.write(f"data: {json.dumps({'type': 'map_data', 'data': itinerary.map_data})}\n\n")
    await response.write(f"data: {json.dumps({'type': 'done'})}\n\n")
```

---

## Step 8: Follow-up Handling

```python
FOLLOW_UP_MODIFIERS = {
    "skip_restaurants": lambda ctx: ctx.update({"include_restaurants": False}),
    "skip_pois": lambda ctx: ctx.update({"include_attractions": False}),
    "faster_charger": lambda ctx: ctx.update({"min_power_kw": 50, "max_detour_km": 20}),
    "skip_stop_N": lambda ctx, n: ctx["stops"].pop(n-1),
    "avoid_tolls": lambda ctx: ctx.update({"avoid_tolls": True}),
    "arrive_with_more_battery": lambda ctx: ctx.update({"min_arrival_soc": 30}),
}

async def handle_follow_up(user_text: str, existing_trip: TripItinerary, 
                            context: AgentContext) -> TripItinerary:
    """
    Process follow-up modifications to an existing trip plan.
    Re-runs only affected pipeline steps (not full re-plan).
    """
    
    modifiers = await extract_modifiers(user_text)  # ["skip_restaurants", "faster_charger"]
    
    updated_context = context.copy()
    for modifier in modifiers:
        if modifier in FOLLOW_UP_MODIFIERS:
            FOLLOW_UP_MODIFIERS[modifier](updated_context)
    
    # Minimal re-computation: only re-fetch POIs if restaurants/attractions changed
    if "skip_restaurants" in modifiers or "skip_pois" in modifiers:
        for stop in existing_trip.stops:
            stop.restaurants = [] if "skip_restaurants" in modifiers else stop.restaurants
            stop.attractions = [] if "skip_pois" in modifiers else stop.attractions
        return existing_trip
    
    # Full re-plan for route/charger changes
    if "faster_charger" in modifiers or "avoid_tolls" in modifiers:
        return await full_replan(updated_context)
    
    return existing_trip
```

---

## VoltScore Computation Engine

```python
async def compute_volt_score(charger_id: str) -> float:
    """
    Runs every 10 minutes per charger via BullMQ job.
    VoltScore = weighted combination of 4 signals.
    """
    
    # Signal 1: Uptime % (last 30 days)
    uptime_data = await db.query("""
        SELECT 
            COUNT(*) FILTER (WHERE status != 'offline') * 100.0 / COUNT(*) as uptime_pct
        FROM volt_score_history 
        WHERE charger_id = $1 
        AND recorded_at > NOW() - INTERVAL '30 days'
    """, charger_id)
    uptime_score = min(100, uptime_data.uptime_pct or 50)
    
    # Signal 2: User reports (last 7 days) — more reports = lower score
    reports_count = await db.scalar("""
        SELECT COUNT(*) FROM charger_dead_reports 
        WHERE charger_id = $1 
        AND created_at > NOW() - INTERVAL '7 days'
        AND status != 'resolved'
    """, charger_id)
    report_penalty = min(40, reports_count * 8)  # max 40 point penalty
    report_score = 100 - report_penalty
    
    # Signal 3: Session success rate (last 7 days)
    session_data = await db.query("""
        SELECT 
            COUNT(*) FILTER (WHERE status = 'completed') * 100.0 / 
            NULLIF(COUNT(*) FILTER (WHERE status IN ('completed','failed')), 0) as success_rate
        FROM sessions 
        WHERE charger_id = $1 
        AND created_at > NOW() - INTERVAL '7 days'
    """, charger_id)
    session_score = session_data.success_rate or 70  # default 70 if no data
    
    # Signal 4: Average review rating (last 30 days) — scale 1-5 → 0-100
    avg_rating = await db.scalar("""
        SELECT AVG(rating) * 20 FROM reviews 
        WHERE charger_id = $1 
        AND created_at > NOW() - INTERVAL '30 days'
        AND is_approved = TRUE
    """, charger_id)
    rating_score = avg_rating or 60  # default 60 if no reviews
    
    # Weighted average
    volt_score = (
        uptime_score   * 0.35 +  # 35% weight: uptime history
        report_score   * 0.30 +  # 30% weight: user reports
        session_score  * 0.25 +  # 25% weight: session success rate
        rating_score   * 0.10    # 10% weight: review ratings
    )
    
    # Determine color band
    if volt_score >= 85:
        color = "green"
    elif volt_score >= 60:
        color = "yellow"
    else:
        color = "red"
    
    # Persist
    await db.execute("""
        UPDATE chargers SET volt_score = $1, volt_score_color = $2, volt_score_updated_at = NOW()
        WHERE id = $3
    """, volt_score, color, charger_id)
    
    await db.execute("""
        INSERT INTO volt_score_history (charger_id, score, uptime_pct, report_count, session_success_rate)
        VALUES ($1, $2, $3, $4, $5)
    """, charger_id, volt_score, uptime_score, reports_count, session_score)
    
    # Broadcast update via Redis → Socket.io
    await redis.publish(f"charger:{charger_id}:volt_score", json.dumps({
        "charger_id": charger_id,
        "volt_score": volt_score,
        "volt_score_color": color
    }))
    
    return volt_score
```
