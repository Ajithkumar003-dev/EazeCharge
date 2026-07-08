# EazeCharge — MVP Scope (90-Day Build Plan)
## Team: 4 People

---

## Team Composition

| Role | Responsibilities |
|---|---|
| Full-Stack Lead (you) | Backend (Node + Fastify), DB schema, API, infra setup |
| Frontend Engineer | Next.js PWA, map integration, charger discovery, session UI |
| Mobile Engineer | React Native + Expo, same features as web |
| AI/ML Engineer | LLM orchestration, VoltScore engine, charger data pipeline |

---

## 90-Day Sprint Plan

### Sprint 1 (Days 1–14): Foundation
**Goal:** Working skeleton — auth, map, basic charger data

| Task | Owner | Done When |
|---|---|---|
| Infra setup: AWS VPC, RDS, ElastiCache, S3, ECS skeleton | FS Lead | `terraform apply` succeeds |
| DB schema: users, vehicles, chargers, sessions (Phase 1 tables) | FS Lead | migrations run on RDS |
| Auth service: Phone OTP (Twilio) + Google OAuth + JWT | FS Lead | Postman test passes |
| Charger data ingestion: Open Charge Map API → PostgreSQL | AI/ML | 3,000+ Indian chargers in DB |
| Map screen (web): Mapbox, charger pins, cluster | Frontend | Pins visible in Bengaluru |
| Map screen (mobile): React Native Maps, same pins | Mobile | Same on iOS simulator |
| Indian EV vehicle database: 50+ models | AI/ML | `/vehicles/catalog` API returns data |
| CI/CD: GitHub Actions → ECR → ECS deploy | FS Lead | Push to main triggers deploy |

### Sprint 2 (Days 15–28): Core Discovery
**Goal:** Users can find, filter, and get details on chargers

| Task | Owner | Done When |
|---|---|---|
| Filter system: connector, power, operator, status, sort | FS Lead + Frontend | All filter combos work |
| Charger detail page: full info, connectors, hours, photos | Frontend + Mobile | Matches Figma spec |
| Real-time charger status: Redis cache, mock status updates | FS Lead | Status updates in <5s |
| Socket.io gateway: charger rooms, status broadcast | FS Lead | Pin color changes live |
| Dead charger reporting API + UI | FS Lead + Frontend | Report flow end-to-end |
| Vehicle setup wizard (web + mobile) | Frontend + Mobile | User can add Nexon EV |
| PostGIS geospatial queries: nearby, along-route | FS Lead | Proximity search accurate |
| User profile screen: vehicles, session history stub | Frontend + Mobile | Profile renders |

### Sprint 3 (Days 29–42): Sessions & Payments
**Goal:** End-to-end charging session with real payment

| Task | Owner | Done When |
|---|---|---|
| Razorpay integration: UPI + cards + webhooks | FS Lead | Test payment ₹1 goes through |
| Session state machine: INITIATED → CHARGING → COMPLETED | FS Lead | Full lifecycle works |
| OCPP bridge: mock CPO WebSocket for testing | FS Lead | MeterValues update session |
| Active session screen: live kWh, cost, timer | Frontend + Mobile | Numbers update in real-time |
| Session summary screen: shareable card, CO₂ saved | Frontend + Mobile | Share card generates image |
| EazeCharge Wallet: balance display, top-up flow | FS Lead + Frontend | Wallet topup works |
| Push notifications: FCM setup, session events | FS Lead | Notification on session end |
| Session history screen | Frontend + Mobile | Past sessions list |

### Sprint 4 (Days 43–56): VoltScore + Reviews
**Goal:** Trust signals that differentiate EazeCharge

| Task | Owner | Done When |
|---|---|---|
| VoltScore computation engine (BullMQ job, all 4 signals) | AI/ML | Score updates every 10 min |
| VoltScore UI: gauge animation, color badges on pins | Frontend + Mobile | Green/yellow/red visible |
| Dead report → VoltScore penalty pipeline | AI/ML | Report drops score in 15 min |
| Review submission: rating, text, photo | Frontend + Mobile | Review saved, pending moderation |
| Review moderation: admin approval queue | FS Lead | Admin can approve/reject |
| Review display: rating summary, list, tips | Frontend + Mobile | Reviews show on detail page |
| VoltScore history chart (operator view stub) | Frontend | Chart renders |

### Sprint 5 (Days 57–70): AI Trip Planner (V1)
**Goal:** Basic AI trip planner working end-to-end

| Task | Owner | Done When |
|---|---|---|
| LangChain agent setup: GPT-4o, 5 tools | AI/ML | Agent responds to trip query |
| get_route tool: OLA Maps integration | AI/ML | Route fetch returns polyline |
| calculate_range tool: vehicle model lookup + factors | AI/ML | Range estimate within 15% accuracy |
| search_chargers tool: PostGIS corridor search | AI/ML | Returns top 3 chargers per segment |
| get_pois tool: Google Places integration | AI/ML | 5 restaurants + 5 attractions returned |
| SSE streaming endpoint | FS Lead | Text streams to frontend |
| AI chat UI (web): streaming text, tool indicators | Frontend | Typewriter works |
| AI chat UI (mobile): same | Mobile | Same on mobile |
| Basic itinerary card: stops, cost, CO₂ | Frontend + Mobile | Renders from structured output |
| Voice input: Whisper API, mic button | Mobile | Voice transcribes correctly |

### Sprint 6 (Days 71–84): Bookings + Polish
**Goal:** Slot booking system + UX polish for launch readiness

| Task | Owner | Done When |
|---|---|---|
| Slot booking API: create, cancel, expiry (BullMQ) | FS Lead | Booking flow complete |
| Booking screen (web + mobile) | Frontend + Mobile | List + cancel works |
| Embedded mini-map in AI itinerary | Frontend | Route visible in chat |
| Onboarding screens: 3 slides, Lottie animations | Frontend + Mobile | Smooth on first launch |
| Charger pin animations: pulse, static, gray | Frontend + Mobile | All 3 states animate |
| i18n setup: English + Hindi for launch | Frontend + Mobile | Full UI in Hindi |
| Offline mode: cached charger list, last-known status | AI/ML + Frontend | Works without network |
| Confetti animation: first session | Frontend + Mobile | Fires correctly once |
| Emergency Assist button → nearest charger + call | Mobile | One-tap works |
| Performance audit: map load <2s, API p95 <300ms | FS Lead | Benchmarks hit |

### Days 85–90: Launch Prep
- Security audit: OWASP Top 10 check
- Load test: k6, simulate 1,000 concurrent users
- App Store submission (iOS + Android)
- Vercel PWA deployment
- Beta user feedback incorporation
- Monitoring: Sentry + PostHog production setup

---

## MVP Feature Matrix (What's In / Out)

| Feature | In MVP | Notes |
|---|---|---|
| Charger discovery map | ✅ | Core |
| Real-time availability | ✅ | Core |
| Charger detail page | ✅ | Core |
| Filters & search | ✅ | Core |
| Phone OTP auth | ✅ | Core |
| Vehicle profile | ✅ | Core |
| Session tracking | ✅ | Core |
| UPI + Card payment | ✅ | Core |
| VoltScore | ✅ | Differentiator |
| Dead charger reports | ✅ | Differentiator |
| Reviews (text + photo) | ✅ | Trust |
| AI Trip Planner (basic) | ✅ | Killer feature |
| Slot booking | ✅ | Key UX |
| Push notifications | ✅ | Retention |
| EazeCharge Wallet | ✅ | Monetization |
| i18n (English + Hindi) | ✅ | Reach |
| Offline mode | ✅ | Critical for India |
| Emergency Assist | ✅ | Safety |
| CO₂ tracker | ✅ | Engagement |
| Onboarding | ✅ | Activation |
| RFID Card | ❌ | Post-MVP |
| Fleet Dashboard | ❌ | Post-MVP |
| OBD2 Telemetry | ❌ | Post-MVP |
| Crypto Payments | ❌ | Post-MVP |
| Operator Portal | ❌ | Post-MVP |
| Community Check-ins | ❌ | Post-MVP |
| Video Reviews | ❌ | Post-MVP |
| Calendar Sync | ❌ | Post-MVP |
| All 11 languages | ❌ | Hindi first, rest in 6 months |

---

## Technical Debt Accepted in MVP
- VoltScore uses mock operator API data until real OCPP integrations go live
- AI planner uses GPT-4o (expensive) → optimize with fine-tuned smaller model post-MVP
- Slot booking doesn't integrate with CPO hardware (confirmed via app, not hardware lock)
- No real-time charger network sync for smaller operators (manual update fallback)
