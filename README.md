# EazeCharge — Complete Product Blueprint
**India's Most Intelligent EV Charging Station Aggregator**
*Tagline: "Charging made easy."*

---

## Documents

| # | Document | Description |
|---|---|---|
| 01 | [PRD](01_PRD.md) | Full feature list (P0/P1/P2), user stories, acceptance criteria |
| 02 | [System Architecture](02_SYSTEM_ARCHITECTURE.md) | Mermaid diagrams, service breakdown, data flows, AWS topology |
| 03 | [Database Schema](03_DATABASE_SCHEMA.md) | 15 PostgreSQL tables with full DDL + PostGIS queries |
| 04 | [API Contract](04_API_CONTRACT.md) | OpenAPI 3.0 for 10 critical flows + WebSocket events |
| 05 | [AI Trip Planner Logic](05_AI_TRIP_PLANNER_LOGIC.md) | Full LangChain pipeline pseudocode, VoltScore engine |
| 06 | [UI Component Tree](06_UI_COMPONENT_TREE.md) | React + React Native full hierarchy, Zustand stores, animation spec |
| 07 | [Go-to-Market Strategy](07_GO_TO_MARKET.md) | India launch plan, partnerships, growth loops, OKRs |
| 08 | [Monetization Model](08_MONETIZATION_MODEL.md) | All revenue streams, unit economics, pricing tiers |
| 09 | [MVP Scope (90 days)](09_MVP_SCOPE.md) | 6-sprint plan for team of 4, feature in/out matrix |
| 10 | [Competitive Moat](10_COMPETITIVE_MOAT.md) | vs Kazam, Statiq, PlugShare, Google Maps — 5 unfair advantages |

---

## Tech Stack Summary

**Web:** Next.js 14 (App Router) · TypeScript · Tailwind + shadcn/ui · Mapbox GL · Zustand · Framer Motion

**Mobile:** React Native + Expo SDK 51 · Expo Router · Reanimated 3 · NativeWind

**Backend:** Node.js + Fastify · Python FastAPI (AI) · PostgreSQL + PostGIS · Redis · Socket.io · BullMQ

**AI:** LangChain · GPT-4o / Claude 3.5 Sonnet · pgvector · Whisper API

**Infra:** AWS ECS Fargate · RDS Multi-AZ · ElastiCache · S3 + CloudFront · Vercel (web)

**Payments:** Razorpay · NOWPayments (crypto) · Twilio (SMS OTP)

---

## Core Differentiators
1. **AI Trip Planner** — LLM with range calculation, real-time charger data, and POI enrichment
2. **VoltScore™** — Charger health intelligence (0–100 score, live-updated)
3. **All-network aggregation** — 8+ charging networks in one app
4. **Bike EV first** — dedicated support for India's 70% two-wheeler EV market
5. **Community layer** — check-ins, tips, social proof
