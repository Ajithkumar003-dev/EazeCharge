# EazeCharge — PostgreSQL Database Schema

All tables use UUID primary keys, `created_at` / `updated_at` timestamps, and row-level soft deletes via `deleted_at`. PostGIS extension enabled.

---

## Extensions

```sql
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS vector; -- pgvector for embeddings
CREATE EXTENSION IF NOT EXISTS pg_trgm; -- fuzzy search
```

---

## 1. users

```sql
CREATE TABLE users (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    phone           VARCHAR(15) UNIQUE,                  -- E.164 format: +919876543210
    email           VARCHAR(255) UNIQUE,
    name            VARCHAR(100) NOT NULL,
    avatar_url      TEXT,
    preferred_lang  VARCHAR(10) DEFAULT 'en',           -- ISO 639-1
    role            VARCHAR(20) DEFAULT 'rider'         -- rider | fleet_manager | operator | admin
        CHECK (role IN ('rider','fleet_manager','operator','admin')),
    wallet_balance  NUMERIC(12,2) DEFAULT 0.00,
    rfid_card_id    VARCHAR(50) UNIQUE,
    is_verified     BOOLEAN DEFAULT FALSE,
    dpdp_consent    BOOLEAN DEFAULT FALSE,               -- DPDP Bill 2023
    dpdp_consent_at TIMESTAMPTZ,
    last_login_at   TIMESTAMPTZ,
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    updated_at      TIMESTAMPTZ DEFAULT NOW(),
    deleted_at      TIMESTAMPTZ
);

CREATE INDEX idx_users_phone ON users(phone);
CREATE INDEX idx_users_email ON users(email);
```

---

## 2. vehicles

```sql
CREATE TABLE vehicles (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    nickname        VARCHAR(50),                         -- "My Nexon", "Office Ola"
    make            VARCHAR(50) NOT NULL,                -- Tata, Ola Electric, Ather...
    model           VARCHAR(100) NOT NULL,               -- Nexon EV Max, S1 Pro...
    year            SMALLINT,
    vehicle_type    VARCHAR(10) NOT NULL                 -- car | bike | three_wheeler
        CHECK (vehicle_type IN ('car','bike','three_wheeler')),
    battery_kwh     NUMERIC(6,2),                        -- Usable battery capacity
    max_range_km    INTEGER,                             -- ARAI certified range
    connector_types VARCHAR(20)[] DEFAULT '{}',          -- ['CCS2','AC_TYPE_2']
    color           VARCHAR(30),
    registration    VARCHAR(20),                         -- MH-12-AB-1234
    is_primary      BOOLEAN DEFAULT FALSE,
    obd2_device_id  VARCHAR(100),                        -- BLE device UUID
    manufacturer_api_token TEXT,                         -- encrypted, for OEM API
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    updated_at      TIMESTAMPTZ DEFAULT NOW(),
    deleted_at      TIMESTAMPTZ
);

CREATE INDEX idx_vehicles_user_id ON vehicles(user_id);
```

---

## 3. chargers (charging stations)

```sql
CREATE TABLE chargers (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    external_id     VARCHAR(100) UNIQUE,                 -- from source API (OCM ID, etc.)
    source          VARCHAR(30) NOT NULL,                -- 'ocm' | 'tata_power' | 'ather' | 'statiq' | 'kazam' | 'manual'
    name            VARCHAR(200) NOT NULL,
    operator        VARCHAR(100),                        -- "TATA Power", "Ather Grid"
    location        GEOMETRY(Point, 4326) NOT NULL,      -- PostGIS point (lng, lat)
    address         TEXT,
    city            VARCHAR(100),
    state           VARCHAR(100),
    pincode         VARCHAR(10),
    
    -- Availability & Status
    status          VARCHAR(20) DEFAULT 'unknown'        -- available | occupied | offline | maintenance
        CHECK (status IN ('available','occupied','offline','maintenance','unknown')),
    total_connectors INTEGER DEFAULT 1,
    available_connectors INTEGER DEFAULT 0,
    
    -- Connector specs (JSONB for flexibility)
    connectors      JSONB NOT NULL DEFAULT '[]',
    -- Example: [{"id": "1", "type": "CCS2", "power_kw": 60, "status": "available", "price_per_kwh": 18.0}]
    
    -- Operational
    operating_hours JSONB,
    -- Example: {"mon": "06:00-22:00", "sun": "08:00-20:00", "24x7": false}
    is_24x7         BOOLEAN DEFAULT FALSE,
    
    -- VoltScore
    volt_score      NUMERIC(5,2) DEFAULT 50.0,          -- 0-100
    volt_score_color VARCHAR(10) DEFAULT 'yellow'
        CHECK (volt_score_color IN ('green','yellow','red')),
    volt_score_updated_at TIMESTAMPTZ,
    
    -- Metadata
    amenities       VARCHAR(50)[] DEFAULT '{}',          -- ['restroom','parking','food']
    vehicle_types   VARCHAR(20)[] DEFAULT '{}',          -- ['car','bike']
    is_fast_charger BOOLEAN DEFAULT FALSE,
    has_canopy      BOOLEAN DEFAULT FALSE,
    photos          TEXT[] DEFAULT '{}',                 -- S3 URLs
    
    -- Sync
    last_synced_at  TIMESTAMPTZ,
    embedding       vector(1536),                        -- pgvector for RAG

    created_at      TIMESTAMPTZ DEFAULT NOW(),
    updated_at      TIMESTAMPTZ DEFAULT NOW(),
    deleted_at      TIMESTAMPTZ
);

CREATE INDEX idx_chargers_location ON chargers USING GIST(location);
CREATE INDEX idx_chargers_status ON chargers(status);
CREATE INDEX idx_chargers_volt_score ON chargers(volt_score DESC);
CREATE INDEX idx_chargers_operator ON chargers(operator);
CREATE INDEX idx_chargers_embedding ON chargers USING ivfflat (embedding vector_cosine_ops);
```

---

## 4. charger_dead_reports

```sql
CREATE TABLE charger_dead_reports (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    charger_id  UUID NOT NULL REFERENCES chargers(id),
    user_id     UUID NOT NULL REFERENCES users(id),
    reason      VARCHAR(30) NOT NULL
        CHECK (reason IN ('not_working','cable_damaged','app_issue','wrong_location','slow_charging','other')),
    notes       TEXT,
    photo_url   TEXT,
    status      VARCHAR(20) DEFAULT 'pending'            -- pending | reviewed | resolved
        CHECK (status IN ('pending','reviewed','resolved')),
    created_at  TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_dead_reports_charger ON charger_dead_reports(charger_id, created_at DESC);
```

---

## 5. volt_score_history (TimescaleDB hypertable or regular with partitioning)

```sql
CREATE TABLE volt_score_history (
    id          BIGSERIAL PRIMARY KEY,
    charger_id  UUID NOT NULL REFERENCES chargers(id),
    score       NUMERIC(5,2) NOT NULL,
    uptime_pct  NUMERIC(5,2),
    report_count INTEGER DEFAULT 0,
    session_success_rate NUMERIC(5,2),
    recorded_at TIMESTAMPTZ DEFAULT NOW()
) PARTITION BY RANGE (recorded_at);

CREATE INDEX idx_volt_history_charger ON volt_score_history(charger_id, recorded_at DESC);
```

---

## 6. sessions (charging sessions)

```sql
CREATE TABLE sessions (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id         UUID NOT NULL REFERENCES users(id),
    charger_id      UUID NOT NULL REFERENCES chargers(id),
    vehicle_id      UUID REFERENCES vehicles(id),
    connector_id    VARCHAR(20),                         -- matches connectors JSONB id
    booking_id      UUID,                               -- FK to bookings (nullable)
    
    -- OCPP fields
    ocpp_transaction_id INTEGER,
    
    -- State machine
    status          VARCHAR(20) DEFAULT 'initiated'
        CHECK (status IN ('initiated','charging','paused','completed','failed','cancelled')),
    
    -- Energy & billing
    energy_kwh      NUMERIC(8,3) DEFAULT 0,             -- from OCPP MeterValues
    energy_cost_inr NUMERIC(10,2) DEFAULT 0,
    price_per_kwh   NUMERIC(6,2),                       -- snapshot at session start
    
    -- Timing
    started_at      TIMESTAMPTZ,
    ended_at        TIMESTAMPTZ,
    duration_minutes INTEGER GENERATED ALWAYS AS (
        EXTRACT(EPOCH FROM (ended_at - started_at)) / 60
    ) STORED,
    
    -- Impact
    co2_saved_kg    NUMERIC(8,3),                       -- computed on session end
    
    -- Payment
    payment_id      UUID,
    payment_method  VARCHAR(30),                         -- 'upi' | 'card' | 'wallet' | 'rfid'
    payment_status  VARCHAR(20) DEFAULT 'pending'
        CHECK (payment_status IN ('pending','captured','failed','refunded')),
    
    soc_start       SMALLINT,                           -- battery % at start
    soc_end         SMALLINT,                           -- battery % at end
    
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    updated_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_sessions_user_id ON sessions(user_id, created_at DESC);
CREATE INDEX idx_sessions_charger_id ON sessions(charger_id, created_at DESC);
CREATE INDEX idx_sessions_status ON sessions(status) WHERE status IN ('initiated','charging');
```

---

## 7. bookings

```sql
CREATE TABLE bookings (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id         UUID NOT NULL REFERENCES users(id),
    charger_id      UUID NOT NULL REFERENCES chargers(id),
    vehicle_id      UUID REFERENCES vehicles(id),
    connector_id    VARCHAR(20),
    
    slot_start      TIMESTAMPTZ NOT NULL,
    slot_end        TIMESTAMPTZ NOT NULL,               -- slot_start + 60min default
    
    status          VARCHAR(20) DEFAULT 'confirmed'
        CHECK (status IN ('confirmed','cancelled','no_show','completed','expired')),
    
    queue_position  INTEGER,                            -- for virtual queue
    queue_notified  BOOLEAN DEFAULT FALSE,
    
    calendar_event_id TEXT,                             -- Google/Apple calendar event ID
    
    cancelled_at    TIMESTAMPTZ,
    cancellation_reason VARCHAR(100),
    
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    updated_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_bookings_charger_slot ON bookings(charger_id, slot_start, status);
CREATE INDEX idx_bookings_user ON bookings(user_id, slot_start DESC);
```

---

## 8. payments

```sql
CREATE TABLE payments (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id         UUID NOT NULL REFERENCES users(id),
    session_id      UUID REFERENCES sessions(id),
    booking_id      UUID REFERENCES bookings(id),
    
    amount_inr      NUMERIC(12,2) NOT NULL,
    currency        VARCHAR(10) DEFAULT 'INR',
    
    method          VARCHAR(30) NOT NULL
        CHECK (method IN ('upi','card','netbanking','wallet','rfid','crypto','corporate')),
    provider        VARCHAR(30),                        -- 'razorpay' | 'coinbase' | 'nowpayments'
    
    -- Provider-specific IDs
    provider_order_id   VARCHAR(100),
    provider_payment_id VARCHAR(100),
    provider_signature  VARCHAR(500),
    
    -- Crypto-specific
    crypto_currency VARCHAR(10),                        -- 'BTC' | 'ETH' | 'USDT'
    crypto_amount   NUMERIC(20,10),
    crypto_address  VARCHAR(100),
    
    status          VARCHAR(20) DEFAULT 'created'
        CHECK (status IN ('created','pending','captured','failed','refunded','disputed')),
    
    -- Wallet cashback
    cashback_inr    NUMERIC(8,2) DEFAULT 0,
    cashback_credited_at TIMESTAMPTZ,
    
    -- GST (for fleet/corporate)
    gst_amount      NUMERIC(10,2),
    invoice_number  VARCHAR(50),
    
    failure_reason  TEXT,
    metadata        JSONB DEFAULT '{}',
    
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    updated_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_payments_user ON payments(user_id, created_at DESC);
CREATE INDEX idx_payments_session ON payments(session_id);
CREATE INDEX idx_payments_status ON payments(status) WHERE status IN ('created','pending');
```

---

## 9. reviews

```sql
CREATE TABLE reviews (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id     UUID NOT NULL REFERENCES users(id),
    charger_id  UUID NOT NULL REFERENCES chargers(id),
    session_id  UUID REFERENCES sessions(id),
    
    rating      SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
    body        TEXT,
    
    -- Media
    photos      TEXT[] DEFAULT '{}',                    -- S3 URLs
    video_url   TEXT,                                   -- max 30s, S3 URL
    
    -- Community features
    tips        TEXT,                                   -- "Needs 2-min warm-up"
    
    -- Moderation
    is_approved BOOLEAN DEFAULT FALSE,
    flagged     BOOLEAN DEFAULT FALSE,
    
    -- Social
    likes       INTEGER DEFAULT 0,
    
    created_at  TIMESTAMPTZ DEFAULT NOW(),
    updated_at  TIMESTAMPTZ DEFAULT NOW(),
    deleted_at  TIMESTAMPTZ
);

CREATE INDEX idx_reviews_charger ON reviews(charger_id, created_at DESC);
CREATE UNIQUE INDEX idx_reviews_session ON reviews(session_id) WHERE session_id IS NOT NULL;
```

---

## 10. trips (AI-planned itineraries)

```sql
CREATE TABLE trips (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id         UUID NOT NULL REFERENCES users(id),
    vehicle_id      UUID REFERENCES vehicles(id),
    
    title           VARCHAR(200),                       -- "Chennai → Salem Trip"
    origin          JSONB NOT NULL,                     -- {name, lat, lng}
    destination     JSONB NOT NULL,
    
    -- Route
    total_distance_km NUMERIC(8,1),
    estimated_duration_minutes INTEGER,
    polyline        TEXT,                               -- encoded polyline
    
    -- Charging stops
    stops           JSONB NOT NULL DEFAULT '[]',
    -- [{order, charger_id, charger_name, lat, lng, arrive_at_est, 
    --   charge_duration_min, cost_est_inr, soc_arrive, soc_depart,
    --   pois: [{name, type, distance_m, rating}],
    --   restaurants: [{name, cuisine, rating, distance_m}]}]
    
    -- Context at planning time
    battery_pct_at_start SMALLINT,
    weather_snapshot JSONB,
    
    -- Status
    status          VARCHAR(20) DEFAULT 'planned'
        CHECK (status IN ('planned','active','completed','abandoned')),
    
    -- AI conversation
    conversation_id UUID,                               -- link to AI chat history
    
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    updated_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_trips_user ON trips(user_id, created_at DESC);
```

---

## 11. notifications

```sql
CREATE TABLE notifications (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id     UUID NOT NULL REFERENCES users(id),
    type        VARCHAR(50) NOT NULL,
    -- Types: session_start | session_end | slot_reminder | low_volt_warning
    -- | charger_available | booking_confirmed | payment_success | emergency
    
    title       VARCHAR(200) NOT NULL,
    body        TEXT NOT NULL,
    data        JSONB DEFAULT '{}',                     -- deep link payload
    
    channel     VARCHAR(20) DEFAULT 'push'
        CHECK (channel IN ('push','sms','email','in_app')),
    
    is_read     BOOLEAN DEFAULT FALSE,
    sent_at     TIMESTAMPTZ,
    read_at     TIMESTAMPTZ,
    
    created_at  TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_notif_user ON notifications(user_id, created_at DESC);
CREATE INDEX idx_notif_unread ON notifications(user_id, is_read) WHERE is_read = FALSE;
```

---

## 12. check_ins (community)

```sql
CREATE TABLE check_ins (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id     UUID NOT NULL REFERENCES users(id),
    charger_id  UUID NOT NULL REFERENCES chargers(id),
    session_id  UUID REFERENCES sessions(id),
    
    message     VARCHAR(280),
    is_public   BOOLEAN DEFAULT TRUE,
    
    created_at  TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_checkins_charger ON check_ins(charger_id, created_at DESC);
```

---

## 13. fleet_organizations

```sql
CREATE TABLE fleet_organizations (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name        VARCHAR(200) NOT NULL,
    gstin       VARCHAR(20),
    address     TEXT,
    
    -- Billing
    billing_email       VARCHAR(255),
    billing_cycle       VARCHAR(20) DEFAULT 'monthly',
    credit_limit_inr    NUMERIC(12,2) DEFAULT 0,
    outstanding_inr     NUMERIC(12,2) DEFAULT 0,
    
    api_key     VARCHAR(100) UNIQUE,                    -- for ERP integration
    
    created_at  TIMESTAMPTZ DEFAULT NOW(),
    updated_at  TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE fleet_members (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    org_id          UUID NOT NULL REFERENCES fleet_organizations(id),
    user_id         UUID NOT NULL REFERENCES users(id),
    role            VARCHAR(20) DEFAULT 'driver',
    cost_center     VARCHAR(50),
    monthly_limit_inr NUMERIC(10,2),
    
    UNIQUE(org_id, user_id)
);
```

---

## 14. operator_profiles

```sql
CREATE TABLE operator_profiles (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id         UUID NOT NULL REFERENCES users(id) UNIQUE,
    business_name   VARCHAR(200) NOT NULL,
    gstin           VARCHAR(20),
    bank_account    JSONB,                              -- encrypted
    
    -- Commission
    platform_fee_pct NUMERIC(4,2) DEFAULT 5.0,
    
    -- Verification
    kyc_status      VARCHAR(20) DEFAULT 'pending'
        CHECK (kyc_status IN ('pending','verified','rejected')),
    
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    updated_at      TIMESTAMPTZ DEFAULT NOW()
);
```

---

## 15. ai_conversations

```sql
CREATE TABLE ai_conversations (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id     UUID NOT NULL REFERENCES users(id),
    
    messages    JSONB NOT NULL DEFAULT '[]',
    -- [{role: 'user'|'assistant', content: '...', timestamp, metadata: {}}]
    
    context     JSONB DEFAULT '{}',
    -- {vehicle_id, current_location, active_trip_id}
    
    created_at  TIMESTAMPTZ DEFAULT NOW(),
    updated_at  TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_conversations_user ON ai_conversations(user_id, updated_at DESC);
```

---

## Key PostGIS Queries

```sql
-- Find chargers within 10km, sorted by distance, min VoltScore 60
SELECT c.*, 
    ST_Distance(c.location::geography, ST_MakePoint(80.2707, 13.0827)::geography) / 1000 AS dist_km
FROM chargers c
WHERE ST_DWithin(
    c.location::geography,
    ST_MakePoint(80.2707, 13.0827)::geography, -- Chennai
    10000 -- 10km in meters
)
AND c.volt_score >= 60
AND c.deleted_at IS NULL
ORDER BY dist_km ASC, c.volt_score DESC
LIMIT 20;

-- Find chargers along a route corridor (route buffered by 5km)
SELECT c.* FROM chargers c
WHERE ST_DWithin(
    c.location::geography,
    ST_Buffer(
        ST_GeomFromText('LINESTRING(80.27 13.08, 78.54 11.66)', 4326)::geography,
        5000 -- 5km corridor
    ),
    0
)
AND c.status = 'available';
```
