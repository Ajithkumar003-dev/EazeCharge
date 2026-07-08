# EazeCharge — Product Requirements Document (PRD)
**Version:** 1.0 | **Date:** April 2026 | **Tagline:** *Charging made easy.*

---

## 1. Executive Summary

EazeCharge is India's most intelligent EV Charging Station Aggregator — a PWA and cross-platform mobile app (cars + bikes) that aggregates charging stations nationwide, provides AI-powered trip planning, real-time slot management, and a social/community layer unmatched by any competitor.

**Mission:** Remove range anxiety from every Indian EV owner through intelligence, reliability, and community.

---

## 2. Target Users

| Persona | Description |
|---|---|
| Daily EV Commuter | Urban professional, charges at home + needs highway stops occasionally |
| Long-distance EV Traveler | Weekend tripper, needs intelligent route planning |
| EV Bike Rider | Ather/Ola Electric/TVS iQube users, needs bike-specific connectors |
| Fleet Manager | Manages 10–500 EVs for logistics/cab aggregators |
| Charger Operator | Business listing their CPE on the platform |

---

## 3. Feature Inventory with Priority

### P0 — Must Have (MVP / Launch Blocker)

| ID | Feature | User Story | Acceptance Criteria |
|---|---|---|---|
| F-001 | Charger Discovery Map | As a user, I want to see all nearby EV chargers on a map | Map loads within 2s; clusters pins; shows 50km radius by default |
| F-002 | Real-time Availability | As a user, I want to see if a charger is free right now | Socket.io updates push within 5s of status change; color-coded pins |
| F-003 | Charger Detail Page | As a user, I want full info before navigating to a charger | Shows: address, connector types, kW, price/unit, VoltScore, operating hours, reviews |
| F-004 | Search & Filters | As a user, I want to filter by connector type, power, operator | All filter combos return results in <500ms; filter state persists in URL |
| F-005 | User Auth | As a user, I want to sign up/log in securely | OTP via SMS (Twilio); Google OAuth; JWT + refresh tokens; DPDP-compliant consent screen |
| F-006 | Vehicle Profile | As a user, I want to register my EV | Indian EV database: 50+ make/model combos; stores: model, year, battery kWh, connector type |
| F-007 | Navigation Handoff | As a user, I want directions to a charger | Deep-link to Google Maps / OLA Maps / Apple Maps with exact coordinates |
| F-008 | Payment — UPI & Cards | As a user, I want to pay for charging via UPI or card | Razorpay integration; PCI-DSS compliant; payment receipt via email + in-app |
| F-009 | Session Tracking | As a user, I want to see my active charging session | Live kWh counter, cost accumulator, duration timer; push notification on session end |
| F-010 | Session History | As a user, I want to review past sessions | Lists: date, charger, kWh, cost, duration, CO₂ saved |

### P1 — Should Have (Post-MVP, Sprint 2–3)

| ID | Feature | User Story | Acceptance Criteria |
|---|---|---|---|
| F-011 | AI Trip Planner | As a user, I want AI to plan my EV road trip | Conversational input; produces itinerary with charge stops + POIs; handles follow-ups |
| F-012 | VoltScore™ | As a user, I want to know charger health before I go | Score 0–100 shown on every charger; updated within 1 hour of new data |
| F-013 | Dead Charger Flagging | As a user, I want to report a broken charger | Report takes <5 taps; affects VoltScore within 15 min; admin review within 24h |
| F-014 | Slot Booking | As a user, I want to book a charger slot in advance | Up to 2h advance booking; slot released if user no-shows after 10 min grace period |
| F-015 | EazeCharge Wallet | As a user, I want a prepaid wallet with cashback | Load via UPI/card; cashback credited within 24h; wallet balance visible in header |
| F-016 | Carbon Tracker | As a user, I want to see my environmental impact | CO₂ saved per session = (kWh × 0.82 kg/kWh ICE equivalent); shareable card |
| F-017 | Community Check-ins | As a user, I want to check in at charging stations | Check-in creates activity; visible to community; earns points |
| F-018 | Photo/Video Reviews | As a user, I want to see real photos of charger condition | 30s video cap; image compression to <500KB; moderation queue |
| F-019 | Push Notifications | As a user, I want alerts on slot availability, session end | FCM; iOS/Android; notification preferences screen |
| F-020 | Multi-vehicle Profile | As a user, I want to add multiple vehicles | Up to 5 vehicles per account; one active at a time; quick switcher |

### P2 — Nice to Have (Roadmap)

| ID | Feature | User Story | Acceptance Criteria |
|---|---|---|---|
| F-021 | RFID Card | As a user, I want a physical card linked to my account | Physical card issued; tap-to-charge at RFID-enabled stations |
| F-022 | Fleet Dashboard | As a fleet manager, I want to manage bulk charging | Bulk scheduling; driver reports; GST invoices |
| F-023 | OBD2 / Telemetry | As a user, I want live SOC from my car | BLE OBD2 dongle pairing; manufacturer API (Tata, MG); auto-suggest charging |
| F-024 | Operator Portal | As an operator, I want to list and manage my chargers | Self-onboarding; revenue dashboard; fault alerts; dynamic pricing |
| F-025 | Crypto Payments | As a user, I want to pay with crypto | BTC/ETH/USDT via NOWPayments; live INR conversion; "experimental" label |
| F-026 | Offline Mode | As a user, I want the app to work in low connectivity | MapTiler offline tiles; SQLite charger cache; trip plan accessible offline |
| F-027 | Emergency Assist | As a stranded user, I want help immediately | One-tap SOS; nearest available charger; click-to-call roadside assistance |
| F-028 | Voice Input | As a driver, I want hands-free trip planning | Whisper API transcription; auto-submit after 2s silence; visual waveform |
| F-029 | Calendar Sync | As a user, I want charging slots in my calendar | Google/Apple Calendar OAuth; ICS export fallback |
| F-030 | i18n (11 languages) | As a user, I want the app in my language | Hindi, Tamil, Telugu, Kannada, Malayalam, Bengali, Marathi, Gujarati, Punjabi, Odia, English |

---

## 4. Non-Functional Requirements

| Category | Requirement |
|---|---|
| Performance | Map load < 2s; API p95 < 300ms; charger status update < 5s |
| Availability | 99.9% uptime SLA; auto-failover; circuit breakers on external APIs |
| Scalability | Support 1M DAU; horizontal pod autoscaling on ECS/Cloud Run |
| Security | OWASP Top 10 compliance; HTTPS enforced; DPDP Bill 2023 compliant |
| Accessibility | WCAG 2.1 AA; VoiceOver/TalkBack support; font scale support |
| Offline | Core map + last-cached chargers accessible without network |
| Localization | All UI strings in 11 Indian languages; INR currency throughout |
| Privacy | No PII shared with third parties without consent; data deletion API |

---

## 5. Out of Scope (v1)

- CPO (Charge Point Operator) hardware management
- EV purchase comparison / reviews
- Insurance claim processing (partnership only, not in-app)
- International markets (India-only for v1)
