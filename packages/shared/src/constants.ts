// ── Design Tokens ──────────────────────────────────────────────────────────────
export const COLORS = {
  electricBlue: '#00D4FF',
  voltGreen: '#39FF14',
  darkBg: '#0A0A0F',
  cardBg: '#12121A',
  cardBgGlass: 'rgba(18,18,26,0.85)',
  textPrimary: '#F0F0F5',
  textSecondary: '#8888AA',
  // VoltScore bands
  voltGreenScore: '#39FF14',
  voltYellow: '#FFD700',
  voltRed: '#FF3B30',
  // Status
  available: '#00C896',
  occupied: '#FF6B35',
  offline: '#555570',
  maintenance: '#FFD700',
} as const

// ── VoltScore ──────────────────────────────────────────────────────────────────
export const VOLT_SCORE = {
  GREEN_THRESHOLD: 85,
  YELLOW_THRESHOLD: 60,
  WEIGHTS: {
    UPTIME: 0.35,
    USER_REPORTS: 0.30,
    SESSION_SUCCESS: 0.25,
    RATINGS: 0.10,
  },
  MAX_REPORT_PENALTY: 40,
  PENALTY_PER_REPORT: 8,
  UPDATE_INTERVAL_MS: 10 * 60 * 1000, // 10 min
} as const

// ── Booking ────────────────────────────────────────────────────────────────────
export const BOOKING = {
  MAX_ADVANCE_HOURS: 2,
  GRACE_PERIOD_MINUTES: 10,
  SLOT_DURATION_MINUTES: 60,
  QUEUE_NOTIFICATION_MINUTES: 10,
} as const

// ── Session ────────────────────────────────────────────────────────────────────
export const SESSION = {
  // CO2 saved: EV kWh × (ICE equivalent emission factor)
  CO2_KG_PER_KWH: 0.82,
  MIN_SOC_RESERVE_PCT: 15, // never plan to arrive below 15%
  TARGET_SOC_HIGHWAY: 80,  // charge to 80% on highway (faster than taper)
  TARGET_SOC_FINAL: 90,    // charge to 90% for final leg
} as const

// ── Range Calculation ──────────────────────────────────────────────────────────
export const RANGE_CALC = {
  TEMP_PENALTY_BELOW_15_PCT_PER_DEGREE: 0.015,
  TEMP_PENALTY_ABOVE_40_PCT_PER_DEGREE: 0.010,
  ELEVATION_WH_PER_100M_GAIN: 100, // ~1 Wh/km per 10m net ascent
  SAFETY_BUFFER: 0.85, // 15% safety margin on top of reserve
} as const

// ── Connector Type Labels ──────────────────────────────────────────────────────
export const CONNECTOR_LABELS: Record<string, string> = {
  CCS2: 'CCS2',
  CHAdeMO: 'CHAdeMO',
  AC_TYPE_2: 'AC Type 2',
  GB_T: 'GB/T',
  BHARAT_AC: 'Bharat AC',
  BHARAT_DC: 'Bharat DC',
} as const

// ── Indian EV Makes ────────────────────────────────────────────────────────────
export const EV_MAKES = [
  'Tata',
  'Ola Electric',
  'Ather Energy',
  'MG',
  'Hyundai',
  'Kia',
  'BYD',
  'TVS',
  'Bajaj',
  'Hero Electric',
  'Ampere',
  'Revolt',
  'BMW',
  'Mercedes',
  'Audi',
  'Volvo',
] as const

// ── Supported Languages ────────────────────────────────────────────────────────
export const SUPPORTED_LANGUAGES = [
  { code: 'en', name: 'English' },
  { code: 'hi', name: 'हिंदी' },
  { code: 'ta', name: 'தமிழ்' },
  { code: 'te', name: 'తెలుగు' },
  { code: 'kn', name: 'ಕನ್ನಡ' },
  { code: 'ml', name: 'മലയാളം' },
  { code: 'bn', name: 'বাংলা' },
  { code: 'mr', name: 'मराठी' },
  { code: 'gu', name: 'ગુજરાતી' },
  { code: 'pa', name: 'ਪੰਜਾਬੀ' },
  { code: 'or', name: 'ଓଡ଼ିଆ' },
] as const

// ── WebSocket Event Names ──────────────────────────────────────────────────────
export const WS_EVENTS = {
  // Client → Server
  SUBSCRIBE_CHARGER: 'subscribe:charger',
  UNSUBSCRIBE_CHARGER: 'unsubscribe:charger',
  SUBSCRIBE_SESSION: 'subscribe:session',
  JOIN_CHARGER_FEED: 'join:charger_feed',
  // Server → Client
  CHARGER_STATUS_UPDATE: 'charger:status_update',
  CHARGER_VOLT_SCORE_UPDATE: 'charger:volt_score_update',
  CHARGER_LIVE_FEED: 'charger:live_feed',
  SESSION_METER_UPDATE: 'session:meter_update',
  SESSION_COMPLETED: 'session:completed',
  BOOKING_SLOT_REMINDER: 'booking:slot_reminder',
} as const
