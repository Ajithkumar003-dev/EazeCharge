-- ─── EazeCharge Database Migrations ─────────────────────────────────────────
-- Migration 001: Initial schema
-- Run: psql $DATABASE_URL -f 001_initial.sql

BEGIN;

-- ─── Extensions ───────────────────────────────────────────────────────────────
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- ─── Helper function: auto-update updated_at ──────────────────────────────────
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ language 'plpgsql';

-- ─── 1. users ─────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS users (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  phone           VARCHAR(15) UNIQUE,
  email           VARCHAR(255) UNIQUE,
  name            VARCHAR(100) NOT NULL DEFAULT 'EV Rider',
  avatar_url      TEXT,
  preferred_lang  VARCHAR(10) DEFAULT 'en',
  role            VARCHAR(20) DEFAULT 'rider'
    CHECK (role IN ('rider','fleet_manager','operator','admin')),
  wallet_balance  NUMERIC(12,2) DEFAULT 0.00 CHECK (wallet_balance >= 0),
  rfid_card_id    VARCHAR(50) UNIQUE,
  is_verified     BOOLEAN DEFAULT FALSE,
  dpdp_consent    BOOLEAN DEFAULT FALSE,
  dpdp_consent_at TIMESTAMPTZ,
  last_login_at   TIMESTAMPTZ,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW(),
  deleted_at      TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_users_phone ON users(phone) WHERE phone IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email) WHERE email IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_users_rfid  ON users(rfid_card_id) WHERE rfid_card_id IS NOT NULL;

CREATE TRIGGER users_updated_at BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ─── 2. vehicles ──────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS vehicles (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  nickname        VARCHAR(50),
  make            VARCHAR(50) NOT NULL,
  model           VARCHAR(100) NOT NULL,
  year            SMALLINT CHECK (year BETWEEN 2000 AND 2030),
  vehicle_type    VARCHAR(20) NOT NULL DEFAULT 'car'
    CHECK (vehicle_type IN ('car','bike','three_wheeler')),
  battery_kwh     NUMERIC(6,2) CHECK (battery_kwh > 0),
  max_range_km    INTEGER CHECK (max_range_km > 0),
  connector_types VARCHAR(20)[] DEFAULT '{}',
  color           VARCHAR(30),
  registration    VARCHAR(20),
  is_primary      BOOLEAN DEFAULT FALSE,
  obd2_device_id  VARCHAR(100),
  manufacturer_api_token TEXT,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW(),
  deleted_at      TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_vehicles_user_id ON vehicles(user_id);

CREATE TRIGGER vehicles_updated_at BEFORE UPDATE ON vehicles
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ─── 3. chargers ──────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS chargers (
  id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  external_id         VARCHAR(100) UNIQUE,
  source              VARCHAR(30) NOT NULL DEFAULT 'manual',
  name                VARCHAR(200) NOT NULL,
  operator            VARCHAR(100),
  location            GEOMETRY(Point, 4326) NOT NULL,
  address             TEXT,
  city                VARCHAR(100),
  state               VARCHAR(100),
  pincode             VARCHAR(10),
  status              VARCHAR(20) DEFAULT 'unknown'
    CHECK (status IN ('available','occupied','offline','maintenance','unknown')),
  total_connectors    INTEGER DEFAULT 1,
  available_connectors INTEGER DEFAULT 0,
  connectors          JSONB NOT NULL DEFAULT '[]',
  operating_hours     JSONB DEFAULT '{}',
  is_24x7             BOOLEAN DEFAULT FALSE,
  volt_score          NUMERIC(5,2) DEFAULT 50.0 CHECK (volt_score BETWEEN 0 AND 100),
  volt_score_color    VARCHAR(10) DEFAULT 'yellow'
    CHECK (volt_score_color IN ('green','yellow','red')),
  volt_score_updated_at TIMESTAMPTZ,
  amenities           VARCHAR(50)[] DEFAULT '{}',
  vehicle_types       VARCHAR(20)[] DEFAULT '{"car"}',
  is_fast_charger     BOOLEAN DEFAULT FALSE,
  has_canopy          BOOLEAN DEFAULT FALSE,
  photos              TEXT[] DEFAULT '{}',
  avg_rating          NUMERIC(3,2) DEFAULT 0,
  total_reviews       INTEGER DEFAULT 0,
  last_synced_at      TIMESTAMPTZ,
  embedding           vector(1536),
  created_at          TIMESTAMPTZ DEFAULT NOW(),
  updated_at          TIMESTAMPTZ DEFAULT NOW(),
  deleted_at          TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_chargers_location     ON chargers USING GIST(location);
CREATE INDEX IF NOT EXISTS idx_chargers_status       ON chargers(status) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_chargers_volt_score   ON chargers(volt_score DESC) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_chargers_operator     ON chargers(operator) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_chargers_city         ON chargers(city) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_chargers_embedding    ON chargers USING ivfflat (embedding vector_cosine_ops)
  WITH (lists = 100);
CREATE INDEX IF NOT EXISTS idx_chargers_connectors   ON chargers USING GIN(connectors);
CREATE INDEX IF NOT EXISTS idx_chargers_vehicle_types ON chargers USING GIN(vehicle_types);

CREATE TRIGGER chargers_updated_at BEFORE UPDATE ON chargers
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ─── 4. charger_dead_reports ──────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS charger_dead_reports (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  charger_id  UUID NOT NULL REFERENCES chargers(id) ON DELETE CASCADE,
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE SET NULL,
  reason      VARCHAR(30) NOT NULL
    CHECK (reason IN ('not_working','cable_damaged','app_issue','wrong_location','slow_charging','other')),
  notes       TEXT CHECK (length(notes) <= 500),
  photo_url   TEXT,
  status      VARCHAR(20) DEFAULT 'pending'
    CHECK (status IN ('pending','reviewed','resolved')),
  reviewed_by UUID REFERENCES users(id),
  reviewed_at TIMESTAMPTZ,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_dead_reports_charger ON charger_dead_reports(charger_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_dead_reports_pending ON charger_dead_reports(charger_id)
  WHERE status = 'pending';
CREATE UNIQUE INDEX IF NOT EXISTS idx_dead_reports_user_charger_day
  ON charger_dead_reports(user_id, charger_id, DATE(created_at));

-- ─── 5. volt_score_history ────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS volt_score_history (
  id                    BIGSERIAL,
  charger_id            UUID NOT NULL REFERENCES chargers(id) ON DELETE CASCADE,
  score                 NUMERIC(5,2) NOT NULL,
  uptime_pct            NUMERIC(5,2),
  report_count          INTEGER DEFAULT 0,
  session_success_rate  NUMERIC(5,2),
  recorded_at           TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  PRIMARY KEY (id, recorded_at)
) PARTITION BY RANGE (recorded_at);

CREATE TABLE volt_score_history_2026
  PARTITION OF volt_score_history
  FOR VALUES FROM ('2026-01-01') TO ('2027-01-01');

CREATE INDEX IF NOT EXISTS idx_volt_history_charger
  ON volt_score_history(charger_id, recorded_at DESC);

-- ─── 6. sessions ──────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS sessions (
  id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id             UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  charger_id          UUID NOT NULL REFERENCES chargers(id) ON DELETE RESTRICT,
  vehicle_id          UUID REFERENCES vehicles(id) ON DELETE SET NULL,
  connector_id        VARCHAR(20) NOT NULL,
  booking_id          UUID,
  ocpp_transaction_id INTEGER,
  status              VARCHAR(20) DEFAULT 'initiated'
    CHECK (status IN ('initiated','charging','paused','completed','failed','cancelled')),
  energy_kwh          NUMERIC(8,3) DEFAULT 0 CHECK (energy_kwh >= 0),
  energy_cost_inr     NUMERIC(10,2) DEFAULT 0 CHECK (energy_cost_inr >= 0),
  price_per_kwh       NUMERIC(6,2) NOT NULL DEFAULT 0,
  started_at          TIMESTAMPTZ,
  ended_at            TIMESTAMPTZ,
  co2_saved_kg        NUMERIC(8,3),
  payment_id          UUID,
  payment_method      VARCHAR(30)
    CHECK (payment_method IN ('upi','card','netbanking','wallet','rfid','crypto','corporate')),
  payment_status      VARCHAR(20) DEFAULT 'pending'
    CHECK (payment_status IN ('pending','captured','failed','refunded')),
  soc_start           SMALLINT CHECK (soc_start BETWEEN 0 AND 100),
  soc_end             SMALLINT CHECK (soc_end BETWEEN 0 AND 100),
  meter_values        JSONB DEFAULT '[]',
  created_at          TIMESTAMPTZ DEFAULT NOW(),
  updated_at          TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sessions_user_id    ON sessions(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sessions_charger_id ON sessions(charger_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sessions_active     ON sessions(status, charger_id)
  WHERE status IN ('initiated','charging');
CREATE INDEX IF NOT EXISTS idx_sessions_ocpp       ON sessions(ocpp_transaction_id)
  WHERE ocpp_transaction_id IS NOT NULL;

CREATE TRIGGER sessions_updated_at BEFORE UPDATE ON sessions
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ─── 7. bookings ──────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS bookings (
  id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id               UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  charger_id            UUID NOT NULL REFERENCES chargers(id) ON DELETE RESTRICT,
  vehicle_id            UUID REFERENCES vehicles(id) ON DELETE SET NULL,
  connector_id          VARCHAR(20) NOT NULL,
  slot_start            TIMESTAMPTZ NOT NULL,
  slot_end              TIMESTAMPTZ NOT NULL,
  status                VARCHAR(20) DEFAULT 'confirmed'
    CHECK (status IN ('confirmed','cancelled','no_show','completed','expired')),
  queue_position        INTEGER,
  queue_notified        BOOLEAN DEFAULT FALSE,
  calendar_event_id     TEXT,
  confirmation_code     VARCHAR(8) NOT NULL DEFAULT UPPER(SUBSTRING(MD5(RANDOM()::TEXT), 1, 8)),
  cancelled_at          TIMESTAMPTZ,
  cancellation_reason   VARCHAR(100),
  created_at            TIMESTAMPTZ DEFAULT NOW(),
  updated_at            TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT bookings_slot_valid CHECK (slot_end > slot_start)
);

CREATE INDEX IF NOT EXISTS idx_bookings_charger_slot
  ON bookings(charger_id, slot_start, status)
  WHERE status = 'confirmed';
CREATE INDEX IF NOT EXISTS idx_bookings_user
  ON bookings(user_id, slot_start DESC);
CREATE INDEX IF NOT EXISTS idx_bookings_upcoming
  ON bookings(slot_start, status)
  WHERE status = 'confirmed' AND slot_start > NOW();

CREATE TRIGGER bookings_updated_at BEFORE UPDATE ON bookings
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ─── 8. payments ──────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS payments (
  id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id               UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  session_id            UUID REFERENCES sessions(id) ON DELETE SET NULL,
  booking_id            UUID REFERENCES bookings(id) ON DELETE SET NULL,
  amount_inr            NUMERIC(12,2) NOT NULL CHECK (amount_inr > 0),
  currency              VARCHAR(10) DEFAULT 'INR',
  method                VARCHAR(30) NOT NULL
    CHECK (method IN ('upi','card','netbanking','wallet','rfid','crypto','corporate')),
  provider              VARCHAR(30),
  provider_order_id     VARCHAR(200),
  provider_payment_id   VARCHAR(200),
  provider_signature    TEXT,
  crypto_currency       VARCHAR(10) CHECK (crypto_currency IN ('BTC','ETH','USDT')),
  crypto_amount         NUMERIC(20,10),
  crypto_address        VARCHAR(200),
  status                VARCHAR(20) DEFAULT 'created'
    CHECK (status IN ('created','pending','captured','failed','refunded','disputed')),
  cashback_inr          NUMERIC(8,2) DEFAULT 0,
  cashback_credited_at  TIMESTAMPTZ,
  gst_amount            NUMERIC(10,2),
  invoice_number        VARCHAR(50) UNIQUE,
  failure_reason        TEXT,
  metadata              JSONB DEFAULT '{}',
  created_at            TIMESTAMPTZ DEFAULT NOW(),
  updated_at            TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_payments_user     ON payments(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payments_session  ON payments(session_id) WHERE session_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_payments_status   ON payments(status) WHERE status IN ('created','pending');
CREATE INDEX IF NOT EXISTS idx_payments_provider ON payments(provider_order_id) WHERE provider_order_id IS NOT NULL;

CREATE TRIGGER payments_updated_at BEFORE UPDATE ON payments
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ─── 9. reviews ───────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS reviews (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  charger_id  UUID NOT NULL REFERENCES chargers(id) ON DELETE CASCADE,
  session_id  UUID REFERENCES sessions(id) ON DELETE SET NULL,
  rating      SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  body        TEXT CHECK (length(body) <= 1000),
  tips        TEXT CHECK (length(tips) <= 280),
  photos      TEXT[] DEFAULT '{}',
  video_url   TEXT,
  is_approved BOOLEAN DEFAULT FALSE,
  flagged     BOOLEAN DEFAULT FALSE,
  likes       INTEGER DEFAULT 0,
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  updated_at  TIMESTAMPTZ DEFAULT NOW(),
  deleted_at  TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_reviews_charger
  ON reviews(charger_id, created_at DESC)
  WHERE is_approved = TRUE AND deleted_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_reviews_session
  ON reviews(session_id) WHERE session_id IS NOT NULL;

CREATE TRIGGER reviews_updated_at BEFORE UPDATE ON reviews
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ─── 10. trips ────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS trips (
  id                      UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id                 UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  vehicle_id              UUID REFERENCES vehicles(id) ON DELETE SET NULL,
  title                   VARCHAR(200),
  origin                  JSONB NOT NULL,
  destination             JSONB NOT NULL,
  total_distance_km       NUMERIC(8,1),
  estimated_duration_min  INTEGER,
  polyline                TEXT,
  stops                   JSONB NOT NULL DEFAULT '[]',
  battery_pct_at_start    SMALLINT CHECK (battery_pct_at_start BETWEEN 0 AND 100),
  weather_snapshot        JSONB,
  total_charge_cost_inr   NUMERIC(10,2),
  total_charge_time_min   INTEGER,
  co2_saved_kg            NUMERIC(8,3),
  status                  VARCHAR(20) DEFAULT 'planned'
    CHECK (status IN ('planned','active','completed','abandoned')),
  conversation_id         UUID,
  created_at              TIMESTAMPTZ DEFAULT NOW(),
  updated_at              TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_trips_user ON trips(user_id, created_at DESC);

CREATE TRIGGER trips_updated_at BEFORE UPDATE ON trips
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ─── 11. notifications ────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS notifications (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type        VARCHAR(50) NOT NULL,
  title       VARCHAR(200) NOT NULL,
  body        TEXT NOT NULL,
  data        JSONB DEFAULT '{}',
  channel     VARCHAR(20) DEFAULT 'push'
    CHECK (channel IN ('push','sms','email','in_app')),
  is_read     BOOLEAN DEFAULT FALSE,
  sent_at     TIMESTAMPTZ,
  read_at     TIMESTAMPTZ,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notif_user   ON notifications(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notif_unread ON notifications(user_id, is_read)
  WHERE is_read = FALSE;

-- ─── 12. check_ins ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS check_ins (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  charger_id  UUID NOT NULL REFERENCES chargers(id) ON DELETE CASCADE,
  session_id  UUID REFERENCES sessions(id) ON DELETE SET NULL,
  message     VARCHAR(280),
  is_public   BOOLEAN DEFAULT TRUE,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_checkins_charger ON check_ins(charger_id, created_at DESC);

-- ─── 13. fleet_organizations ──────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS fleet_organizations (
  id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name              VARCHAR(200) NOT NULL,
  gstin             VARCHAR(20),
  address           TEXT,
  billing_email     VARCHAR(255),
  billing_cycle     VARCHAR(20) DEFAULT 'monthly',
  credit_limit_inr  NUMERIC(12,2) DEFAULT 0,
  outstanding_inr   NUMERIC(12,2) DEFAULT 0,
  api_key           VARCHAR(100) UNIQUE DEFAULT ENCODE(GEN_RANDOM_BYTES(32), 'hex'),
  created_at        TIMESTAMPTZ DEFAULT NOW(),
  updated_at        TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS fleet_members (
  id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  org_id            UUID NOT NULL REFERENCES fleet_organizations(id) ON DELETE CASCADE,
  user_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role              VARCHAR(20) DEFAULT 'driver' CHECK (role IN ('admin','driver')),
  cost_center       VARCHAR(50),
  monthly_limit_inr NUMERIC(10,2),
  created_at        TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(org_id, user_id)
);

-- ─── 14. operator_profiles ────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS operator_profiles (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE UNIQUE,
  business_name   VARCHAR(200) NOT NULL,
  gstin           VARCHAR(20),
  bank_account    TEXT, -- encrypted JSON
  platform_fee_pct NUMERIC(4,2) DEFAULT 5.0,
  kyc_status      VARCHAR(20) DEFAULT 'pending'
    CHECK (kyc_status IN ('pending','verified','rejected')),
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);

-- ─── 15. ai_conversations ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS ai_conversations (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  messages    JSONB NOT NULL DEFAULT '[]',
  context     JSONB DEFAULT '{}',
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  updated_at  TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_conversations_user ON ai_conversations(user_id, updated_at DESC);

CREATE TRIGGER ai_convos_updated_at BEFORE UPDATE ON ai_conversations
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ─── Seed: Vehicle Catalog ────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS vehicle_catalog (
  id              SERIAL PRIMARY KEY,
  make            VARCHAR(50) NOT NULL,
  model           VARCHAR(100) NOT NULL,
  year_from       SMALLINT,
  year_to         SMALLINT,
  vehicle_type    VARCHAR(20) NOT NULL,
  battery_kwh     NUMERIC(6,2),
  max_range_km    INTEGER,
  connector_types VARCHAR(20)[] DEFAULT '{}',
  wh_per_km_city  INTEGER,
  wh_per_km_highway INTEGER,
  image_url       TEXT,
  UNIQUE(make, model, year_from)
);

INSERT INTO vehicle_catalog (make, model, year_from, year_to, vehicle_type, battery_kwh, max_range_km, connector_types, wh_per_km_city, wh_per_km_highway) VALUES
  ('Tata',         'Nexon EV',          2019, 2021, 'car', 30.2, 312,  '{"CCS2","BHARAT_DC"}', 105, 130),
  ('Tata',         'Nexon EV Prime',    2022, 2023, 'car', 30.2, 312,  '{"CCS2","BHARAT_DC"}', 105, 130),
  ('Tata',         'Nexon EV Max',      2022, 2024, 'car', 40.5, 437,  '{"CCS2","BHARAT_DC"}',  95, 120),
  ('Tata',         'Tigor EV',          2021, 2024, 'car', 26.0, 306,  '{"CCS2","BHARAT_DC"}', 110, 138),
  ('Tata',         'Punch EV',          2024, 2025, 'car', 35.0, 421,  '{"CCS2","AC_TYPE_2"}',  90, 115),
  ('MG',           'ZS EV',             2020, 2024, 'car', 50.3, 461,  '{"CCS2","AC_TYPE_2"}',  90, 115),
  ('MG',           'Comet EV',          2023, 2025, 'car', 17.3, 230,  '{"CCS2","AC_TYPE_2"}', 100, 130),
  ('Hyundai',      'Kona Electric',     2019, 2022, 'car', 39.2, 452,  '{"CCS2","AC_TYPE_2"}',  80, 105),
  ('Hyundai',      'Ioniq 5',           2022, 2025, 'car', 72.6, 631,  '{"CCS2","AC_TYPE_2"}',  70,  90),
  ('Kia',          'EV6',               2022, 2025, 'car', 77.4, 708,  '{"CCS2","AC_TYPE_2"}',  68,  88),
  ('BYD',          'Atto 3',            2022, 2025, 'car', 60.5, 521,  '{"CCS2","AC_TYPE_2"}',  75,  98),
  ('Ola Electric', 'S1 Air',            2022, 2025, 'bike', 2.5, 101, '{"BHARAT_AC"}',          25,  35),
  ('Ola Electric', 'S1',                2021, 2025, 'bike', 3.97, 141, '{"BHARAT_AC"}',          25,  35),
  ('Ola Electric', 'S1 Pro Gen2',       2022, 2025, 'bike', 3.97, 195, '{"BHARAT_AC"}',          20,  28),
  ('Ather Energy', '450X',              2020, 2025, 'bike', 2.9, 146,  '{"BHARAT_AC"}',          20,  28),
  ('Ather Energy', '450S',              2023, 2025, 'bike', 2.9, 115,  '{"BHARAT_AC"}',          22,  30),
  ('TVS',          'iQube S',           2020, 2025, 'bike', 4.56, 145, '{"BHARAT_AC"}',          25,  35),
  ('Bajaj',        'Chetak Premium',    2020, 2025, 'bike', 3.0, 126,  '{"BHARAT_AC"}',          24,  32),
  ('Hero Electric','Optima HX',         2020, 2024, 'bike', 1.76, 82,  '{"BHARAT_AC"}',          22,  30),
  ('Revolt',       'RV400',             2019, 2024, 'bike', 3.24, 150, '{"BHARAT_AC"}',          20,  27)
ON CONFLICT DO NOTHING;

COMMIT;
