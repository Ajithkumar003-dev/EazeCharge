# EazeCharge — Monetization Model

---

## Revenue Stream Overview

| Stream | Model | Year 1 Target | Year 3 Target |
|---|---|---|---|
| Transaction Commission | % per session | ₹20L/month | ₹2Cr/month |
| Operator SaaS | Monthly subscription | ₹5L/month | ₹50L/month |
| Premium Subscriptions | Monthly/Annual | ₹3L/month | ₹30L/month |
| Fleet Contracts | Annual ACV | ₹10L/month | ₹1Cr/month |
| Advertising (CPM/CPC) | Near-charger ads | ₹2L/month | ₹20L/month |
| RFID Card Issuance | One-time fee | ₹1L/month | ₹5L/month |
| **Total** | | **~₹41L/month** | **~₹4Cr/month** |

---

## 1. Transaction Commission (Core Revenue)

**Model:** EazeCharge takes 5–8% of every charging transaction processed through the platform.

```
Example:
- User charges 30 kWh at ₹18/kWh = ₹540 session cost
- EazeCharge commission: 6% = ₹32.4 per session
- At 10,000 sessions/month → ₹3.24L/month
```

**Implementation:**
- Razorpay split payment: automatically routes 94% to operator, 6% to EazeCharge
- Commission rate varies: 8% for non-partner networks, 5% for premium partners
- No commission on wallet top-ups (only on wallet spends)

---

## 2. Operator SaaS — Charger Management Portal

**Tiers:**

| Plan | Price | Features |
|---|---|---|
| Starter | ₹999/charger/month | Listing, basic analytics, availability updates |
| Growth | ₹2,499/charger/month | + Priority placement, dynamic pricing, fault alerts, review management |
| Enterprise | Custom | + White-label portal, ERP API, dedicated CSM, SLA guarantee |

**Target operators:** Hotels, malls, apartment complexes, corporate campuses, petrol station chains

**Value prop:** One portal to manage all chargers, see revenue, handle faults — vs. building their own

---

## 3. Premium Subscriptions (EazeCharge+)

| Plan | Monthly | Annual | Benefits |
|---|---|---|---|
| Basic | Free | Free | Discovery, navigation, basic session tracking |
| Plus | ₹149/month | ₹999/year | No commission on sessions (pay direct), AI trip planner (5 trips/month), priority booking |
| Pro | ₹349/month | ₹2,499/year | Unlimited AI trips, advance booking (4h window), RFID card included, offline maps |
| Family | ₹499/month | ₹3,499/year | Pro for up to 4 vehicles/accounts |

**Economics:**
- At 5% conversion of 100K MAU → 5,000 paying subscribers
- Avg. ₹200/month blended ARPU → ₹10L/month

---

## 4. Fleet Contracts (B2B)

**Pricing:** ₹15,000–₹1,00,000/month depending on fleet size

| Fleet Size | Monthly Fee | Features |
|---|---|---|
| 10–50 EVs | ₹15,000/month | Driver accounts, bulk booking, GST invoices |
| 50–200 EVs | ₹35,000/month | + Cost center, custom reports, dedicated support |
| 200+ EVs | Custom | + ERP API, white-label, SLA, account manager |

**Target:** Swiggy/Zomato delivery fleets, BluSmart/Ola cab fleets, e-commerce last-mile (Meesho, Flipkart), corporate IT parks (TCS, Infosys shuttle EVs)

---

## 5. Near-Charger Advertising

**Concept:** When users are at/near a charging station, show contextual ads for nearby businesses.

**Formats:**
- **Sponsored Restaurant Placement:** Restaurant pays to appear at top of "Nearby Food" tab → ₹5–15 CPC
- **Sponsored Attraction:** Temple/mall/hotel pays for featured card during charging stop → ₹3 CPM
- **Operator Promoted Listing:** Charger operators pay for "Featured" badge in search results → ₹2,999/month/charger
- **EV Ecosystem Ads:** Tata Motors, Ather Grid, MG, insurance companies target EV owners → ₹200–500 CPM (premium EV-owner audience)

**Revenue model:**
- Charging session = 30–60 min dwell time → high-value captive audience
- Partnership with Zomato for restaurant ads (revenue share)

---

## 6. RFID Card

- Physical card: ₹499 one-time issuance fee (includes ₹100 wallet credit)
- Works at all RFID-enabled stations without app required
- Replacement card: ₹199
- Corporate cards: ₹299/card for bulk (10+)

---

## 7. Future Revenue Streams (Year 2+)

| Stream | Description |
|---|---|
| Green Credits Marketplace | Sell verified carbon credits earned from EV sessions to corporations for CSR |
| EV Financing Referral | Refer EV purchase loan to Bajaj Finance / HDFC → ₹3,000–8,000 per loan |
| Insurance Referral | EV insurance (Acko, Tata AIG) → ₹500–2,000 per policy |
| Charging-as-a-Service | Manage end-to-end charging infrastructure for real estate developers |
| Data API | Anonymized charging pattern data sold to grid operators / DISCOM for demand forecasting |

---

## Unit Economics (Year 1 Target: 10K sessions/month)

```
Revenue per session:
  Transaction commission:    ₹32  (avg ₹540 × 6%)
  Allocated subscription:    ₹20  (₹10L/month ÷ 50K sessions)
  Allocated ad revenue:      ₹4   (₹2L/month ÷ 50K sessions)
  ─────────────────────────────
  Total revenue/session:     ₹56

Cost per session:
  Payment processing (2%):   ₹11
  AWS infra (allocated):     ₹8
  Support (allocated):       ₹5
  OCPP bridge:               ₹2
  ─────────────────────────────
  Total cost/session:        ₹26

Contribution margin:         ₹30/session (~54% gross margin)
```

---

## Pricing Philosophy
- **Consumers pay nothing extra** — EazeCharge charges operators, not users (for basic tier)
- **Make premium worth it** — no-commission Plus plan recoups cost at ~4 sessions/month
- **Fleet is the growth engine** — B2B sales higher ACV, lower churn, recurring
- **Operators self-fund** — SaaS revenue from operators subsidizes consumer acquisition
