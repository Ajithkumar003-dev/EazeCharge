"""POI and restaurant search tool"""
import json
import os
import httpx
from langchain_core.tools import tool
from haversine import haversine, Unit


@tool
async def get_pois_and_restaurants(
    lat: float,
    lng: float,
    charge_duration_min: int = 45,
    include_restaurants: bool = True,
    include_attractions: bool = True,
) -> str:
    """
    Find restaurants and attractions near a charging stop.

    Restaurants: within 2km, rating ≥ 4.0
    Attractions: within 5km, filtered to fit within charging window

    Returns JSON with: restaurants[], attractions[]
    Each item: name, rating, distance_m, type, open_now, maps_url
    """
    google_key = os.environ.get("GOOGLE_MAPS_API_KEY")

    restaurants = []
    attractions = []

    if google_key:
        async with httpx.AsyncClient(timeout=10.0) as client:
            if include_restaurants:
                resp = await client.get(
                    "https://maps.googleapis.com/maps/api/place/nearbysearch/json",
                    params={
                        "location": f"{lat},{lng}",
                        "radius": 2000,
                        "type": "restaurant",
                        "key": google_key,
                        "minprice": 1,
                    },
                )
                if resp.status_code == 200:
                    places = resp.json().get("results", [])
                    for p in places:
                        if p.get("rating", 0) >= 4.0:
                            ploc = p["geometry"]["location"]
                            dist_m = haversine(
                                (lat, lng), (ploc["lat"], ploc["lng"]), unit=Unit.METERS
                            )
                            restaurants.append({
                                "name": p["name"],
                                "rating": p.get("rating"),
                                "distance_m": round(dist_m),
                                "cuisine": _extract_cuisine(p.get("types", [])),
                                "price_level": p.get("price_level"),
                                "open_now": p.get("opening_hours", {}).get("open_now"),
                                "photo_url": _get_photo_url(p, google_key),
                                "maps_url": f"https://www.google.com/maps/place/?q=place_id:{p['place_id']}",
                            })

                    restaurants = sorted(restaurants, key=lambda x: (
                        -(x.get("rating") or 0), x["distance_m"]
                    ))[:5]

            if include_attractions:
                resp = await client.get(
                    "https://maps.googleapis.com/maps/api/place/nearbysearch/json",
                    params={
                        "location": f"{lat},{lng}",
                        "radius": 5000,
                        "type": "tourist_attraction",
                        "key": google_key,
                    },
                )
                if resp.status_code == 200:
                    places = resp.json().get("results", [])
                    for p in places:
                        ploc = p["geometry"]["location"]
                        dist_m = haversine(
                            (lat, lng), (ploc["lat"], ploc["lng"]), unit=Unit.METERS
                        )
                        visit_time = _estimate_visit_time(p.get("types", []))
                        # Only include if fits in charge window
                        if visit_time <= charge_duration_min * 0.9:
                            attractions.append({
                                "name": p["name"],
                                "type": _get_attraction_type(p.get("types", [])),
                                "rating": p.get("rating"),
                                "distance_m": round(dist_m),
                                "time_needed_min": visit_time,
                                "maps_url": f"https://www.google.com/maps/place/?q=place_id:{p['place_id']}",
                            })

                    # Also search for temples (popular in India)
                    resp2 = await client.get(
                        "https://maps.googleapis.com/maps/api/place/nearbysearch/json",
                        params={
                            "location": f"{lat},{lng}",
                            "radius": 5000,
                            "keyword": "temple",
                            "key": google_key,
                        },
                    )
                    if resp2.status_code == 200:
                        for p in resp2.json().get("results", []):
                            ploc = p["geometry"]["location"]
                            dist_m = haversine(
                                (lat, lng), (ploc["lat"], ploc["lng"]), unit=Unit.METERS
                            )
                            if dist_m <= 5000:
                                attractions.append({
                                    "name": p["name"],
                                    "type": "temple",
                                    "rating": p.get("rating"),
                                    "distance_m": round(dist_m),
                                    "time_needed_min": 30,
                                    "maps_url": f"https://www.google.com/maps/place/?q=place_id:{p['place_id']}",
                                })

                    attractions = sorted(attractions, key=lambda x: (
                        -(x.get("rating") or 0), x["distance_m"]
                    ))[:5]
    else:
        # Mock data for dev
        restaurants = [
            {"name": "Highway Dhaba", "rating": 4.2, "distance_m": 300, "cuisine": "Indian",
             "price_level": 1, "open_now": True, "maps_url": "#"},
        ]
        attractions = [
            {"name": "Local Temple", "type": "temple", "rating": 4.5, "distance_m": 1200,
             "time_needed_min": 30, "maps_url": "#"},
        ]

    return json.dumps({
        "restaurants": restaurants,
        "attractions": attractions,
        "charge_duration_min": charge_duration_min,
    })


def _extract_cuisine(types: list[str]) -> str:
    cuisine_map = {
        "restaurant": "Multi-cuisine", "cafe": "Café", "bakery": "Bakery",
        "meal_takeaway": "Takeaway", "bar": "Bar & Grill",
        "indian_restaurant": "Indian", "chinese_restaurant": "Chinese",
    }
    for t in types:
        if t in cuisine_map:
            return cuisine_map[t]
    return "Restaurant"


def _get_attraction_type(types: list[str]) -> str:
    type_map = {
        "amusement_park": "Amusement Park", "museum": "Museum", "park": "Park",
        "shopping_mall": "Shopping Mall", "movie_theater": "Cinema",
        "tourist_attraction": "Tourist Spot", "place_of_worship": "Temple/Mosque/Church",
        "natural_feature": "Nature Spot",
    }
    for t in types:
        if t in type_map:
            return type_map[t]
    return "Attraction"


def _estimate_visit_time(types: list[str]) -> int:
    """Estimate time needed at an attraction in minutes"""
    time_map = {
        "amusement_park": 180, "museum": 90, "park": 45,
        "shopping_mall": 60, "movie_theater": 150,
        "tourist_attraction": 45, "place_of_worship": 30,
    }
    for t in types:
        if t in time_map:
            return time_map[t]
    return 30  # default 30 minutes


def _get_photo_url(place: dict, api_key: str) -> str | None:
    photos = place.get("photos", [])
    if photos:
        ref = photos[0].get("photo_reference")
        if ref:
            return f"https://maps.googleapis.com/maps/api/place/photo?maxwidth=400&photo_reference={ref}&key={api_key}"
    return None
