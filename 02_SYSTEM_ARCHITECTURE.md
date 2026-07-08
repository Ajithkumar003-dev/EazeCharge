# EazeCharge — System Architecture

## Architecture Diagram (Mermaid.js)

```mermaid
graph TB
    %% ─── CLIENT LAYER ───────────────────────────────────────────────
    subgraph Clients["CLIENT LAYER"]
        PWA["Next.js 14 PWA\n(Vercel)"]
        RN["React Native\n+ Expo (iOS/Android)"]
    end

    %% ─── API GATEWAY ─────────────────────────────────────────────────
    subgraph Gateway["API GATEWAY (AWS ALB + Kong)"]
        APIGW["Kong API Gateway\nRate Limit · Auth · CORS · i18n Header"]
    end

    %% ─── CORE MICROSERVICES ──────────────────────────────────────────
    subgraph Services["CORE SERVICES (ECS Fargate / Cloud Run)"]
        AuthSvc["Auth Service\n(Node + Fastify)\nJWT · OAuth · OTP"]
        UserSvc["User Service\nProfile · Vehicles · Wallet"]
        ChargerSvc["Charger Service\nDiscovery · PostGIS · VoltScore"]
        SessionSvc["Session Service\nOCPP · Live tracking · Billing"]
        BookingSvc["Booking Service\nSlots · Queue · Calendar"]
        PaymentSvc["Payment Service\nRazorpay · Crypto · RFID"]
        TripSvc["Trip Service\nRoute · POI · Itinerary"]
        NotifSvc["Notification Service\nFCM · SMS · Email"]
        FleetSvc["Fleet Service\nBulk · GST · Reports"]
        OperatorSvc["Operator Portal Service\nOnboarding · Pricing · Faults"]
    end

    %% ─── AI / LLM LAYER ─────────────────────────────────────────────
    subgraph AI["AI / LLM LAYER (Python FastAPI)"]
        LLMOrch["LLM Orchestrator\n(LangChain)"]
        IntentClass["Intent Classifier\n(fine-tuned)"]
        RAGEngine["RAG Engine\n(pgvector / Pinecone)"]
        VoiceSvc["Voice Service\n(Whisper API)"]
        RangeCalc["Range Calculator\nML Model (terrain+weather)"]
    end

    %% ─── REAL-TIME LAYER ─────────────────────────────────────────────
    subgraph Realtime["REAL-TIME LAYER"]
        WSGateway["Socket.io Gateway\n(Node Cluster)"]
        OCPPBridge["OCPP Bridge\n(ocpp-j 1.6 / 2.0)"]
        BullMQ["BullMQ Workers\n(slot expiry · notifications)"]
    end

    %% ─── DATA LAYER ──────────────────────────────────────────────────
    subgraph Data["DATA LAYER"]
        PG["PostgreSQL 15 + PostGIS\n(RDS Multi-AZ)"]
        Redis["Redis 7 Cluster\n(ElastiCache)\nAvailability Cache · Sessions · Queue"]
        S3["S3 + CloudFront\nMedia · Tiles · Exports"]
        VectorDB["pgvector extension\nCharger + POI embeddings"]
        InfluxDB["InfluxDB / TimescaleDB\nTelemetry · VoltScore time-series"]
    end

    %% ─── EXTERNAL APIs ───────────────────────────────────────────────
    subgraph External["EXTERNAL APIs"]
        OLAMaps["OLA Maps / Google Maps\nRouting · Places · Geocoding"]
        OCM["Open Charge Map API\nPublic charger data"]
        TATA["TATA Power / Ather /\nStatiq / Kazam APIs"]
        WeatherAPI["OpenWeatherMap\nTemp for range calc"]
        Razorpay["Razorpay\nUPI · Cards · Wallets"]
        Crypto["NOWPayments\nBTC · ETH · USDT"]
        FCM["Firebase Cloud\nMessaging"]
        Twilio["Twilio\nSMS OTP"]
        Zomato["Zomato / Google Places\nRestaurants · POIs"]
        OpenAI["OpenAI GPT-4o /\nAnthropic Claude"]
        Whisper["Whisper API\nVoice transcription"]
    end

    %% ─── OBSERVABILITY ───────────────────────────────────────────────
    subgraph Obs["OBSERVABILITY"]
        Sentry["Sentry\nError tracking"]
        PostHog["PostHog\nProduct analytics"]
        CloudWatch["AWS CloudWatch\nMetrics · Alarms · Logs"]
    end

    %% ─── CONNECTIONS ─────────────────────────────────────────────────
    Clients --> APIGW
    APIGW --> AuthSvc & UserSvc & ChargerSvc & SessionSvc & BookingSvc
    APIGW --> PaymentSvc & TripSvc & NotifSvc & FleetSvc & OperatorSvc

    TripSvc --> LLMOrch
    LLMOrch --> IntentClass & RAGEngine & RangeCalc
    LLMOrch --> OpenAI
    RAGEngine --> VectorDB
    VoiceSvc --> Whisper

    ChargerSvc --> PostGIS
    ChargerSvc --> Redis
    SessionSvc --> OCPPBridge
    OCPPBridge --> TATA
    OCPPBridge --> WSGateway
    WSGateway --> Clients

    BullMQ --> NotifSvc
    NotifSvc --> FCM & Twilio

    ChargerSvc --> OCM & TATA
    TripSvc --> OLAMaps & Zomato & WeatherAPI
    PaymentSvc --> Razorpay & Crypto
    AuthSvc --> Twilio

    Services --> PG & Redis & S3
    InfluxDB --> ChargerSvc
    ChargerSvc --> InfluxDB

    Services --> Sentry & PostHog & CloudWatch
```

---

## Service Responsibilities

### Auth Service
- Phone OTP (Twilio), Google OAuth 2.0, Apple Sign-in
- JWT (access 15min) + Refresh token (30 days, stored in Redis)
- DPDP consent recording with timestamp + IP

### Charger Service
- Aggregates data from Open Charge Map, TATA Power, Ather Grid, Statiq, ChargeZone, Kazam, BPCL, Zeon via scheduled sync jobs (BullMQ, every 5min)
- Geospatial queries via PostGIS `ST_DWithin` and `ST_Distance`
- VoltScore computation engine (runs every 10min per charger)
- Dead charger report processor: 3+ reports in 24h triggers score penalty

### Session Service
- OCPP 1.6/2.0 message handler (StartTransaction, MeterValues, StopTransaction)
- Real-time cost accumulator (price/kWh × meter value delta)
- Session state machine: INITIATED → CHARGING → PAUSED → COMPLETED → BILLED

### AI/LLM Orchestrator
- LangChain Agent with tools: `search_chargers`, `get_route`, `get_pois`, `get_weather`, `calculate_range`
- RAG over pgvector: charger descriptions, user tips, historical session data
- Streaming response via Server-Sent Events (SSE) to frontend
- Context window management: last 10 conversation turns kept

### Real-time Layer
- Socket.io rooms: one per charger_id (operators push status updates)
- OCPP Bridge translates OCPP-J WebSocket messages to internal events
- BullMQ handles: slot expiry (15min no-show → release), notification dispatch, charger sync jobs

---

## Data Flow: Real-time Charger Availability

```
CPO Hardware → OCPP-J WebSocket → OCPPBridge
    → Publish to Redis Pub/Sub channel "charger:{id}:status"
    → Socket.io Gateway subscribes → broadcasts to room "charger:{id}"
    → PWA/Mobile client receives update → updates pin color + detail card
    → ChargerService also writes new status to PostgreSQL (for history)
```

## Data Flow: AI Trip Planner

```
User Voice/Text → Whisper (if voice) → LLM Orchestrator
    → Intent Classifier: "trip_planning" intent detected
    → Extract: origin, destination, vehicle_model, battery_pct
    → Tool: get_route(origin, dest) → OLA Maps Directions API
    → Tool: calculate_range(vehicle, battery_pct, weather, terrain)
    → Tool: search_chargers(waypoints, range_budget, min_voltscore=3.5)
    → Tool: get_pois(charger_locations, radius_km=5)
    → Tool: get_restaurants(charger_locations, radius_km=2, min_rating=4.0)
    → Assemble itinerary → Stream via SSE to client
    → Client renders rich itinerary card with embedded mini-map
```

---

## Infrastructure Topology

```
Region: ap-south-1 (Mumbai)

VPC:
  Public Subnets: ALB, NAT Gateway
  Private Subnets: ECS Tasks, RDS, ElastiCache

ECS Fargate:
  - Core services: 2 tasks min, 10 max (CPU-based autoscaling)
  - Socket.io Gateway: 3 tasks fixed (sticky sessions via ALB)
  - OCPP Bridge: 2 tasks (stateful, NLB for WebSocket persistence)

RDS PostgreSQL:
  - Multi-AZ: Primary in ap-south-1a, Standby in ap-south-1b
  - Read Replica: ap-south-1c (for analytics queries)
  - Storage: io2, 500GB initial, autoscaling to 2TB

ElastiCache Redis:
  - Cluster mode: 3 shards × 2 replicas
  - m6g.large nodes

S3 + CloudFront:
  - Media bucket (user uploads): presigned URL upload, CloudFront CDN
  - Map tiles bucket: MBTiles for offline support
  - Exports bucket: fleet reports, session exports

CI/CD: GitHub Actions → ECR → ECS Blue/Green deployment
```
