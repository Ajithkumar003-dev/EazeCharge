# EazeCharge — API Contract (OpenAPI 3.0)
# 10 Critical Flows

```yaml
openapi: 3.0.3
info:
  title: EazeCharge API
  version: 1.0.0
  description: India's most intelligent EV Charging Station Aggregator
servers:
  - url: https://api.eazecharge.in/v1
    description: Production
  - url: https://api-staging.eazecharge.in/v1
    description: Staging

components:
  securitySchemes:
    BearerAuth:
      type: http
      scheme: bearer
      bearerFormat: JWT
  schemas:
    Error:
      type: object
      properties:
        code: { type: string }
        message: { type: string }
    Charger:
      type: object
      properties:
        id: { type: string, format: uuid }
        name: { type: string }
        operator: { type: string }
        location:
          type: object
          properties:
            lat: { type: number }
            lng: { type: number }
        address: { type: string }
        status: { type: string, enum: [available, occupied, offline, maintenance] }
        volt_score: { type: number, minimum: 0, maximum: 100 }
        volt_score_color: { type: string, enum: [green, yellow, red] }
        connectors:
          type: array
          items:
            type: object
            properties:
              id: { type: string }
              type: { type: string, enum: [CCS2, CHAdeMO, AC_TYPE_2, GB_T, BHARAT_AC, BHARAT_DC] }
              power_kw: { type: number }
              status: { type: string, enum: [available, occupied, faulted] }
              price_per_kwh: { type: number }
        distance_km: { type: number }
        rating: { type: number }
        total_reviews: { type: integer }

security:
  - BearerAuth: []

paths:

  # ─── FLOW 1: AUTH — Phone OTP ──────────────────────────────────────────
  /auth/otp/send:
    post:
      tags: [Auth]
      summary: Send OTP to phone number
      security: []
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [phone]
              properties:
                phone:
                  type: string
                  pattern: '^\+91[6-9]\d{9}$'
                  example: "+919876543210"
      responses:
        200:
          description: OTP sent
          content:
            application/json:
              schema:
                type: object
                properties:
                  request_id: { type: string }
                  expires_in: { type: integer, description: "seconds" }
        429:
          description: Rate limit exceeded (5 attempts/hour)

  /auth/otp/verify:
    post:
      tags: [Auth]
      summary: Verify OTP and get tokens
      security: []
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [phone, otp, request_id]
              properties:
                phone: { type: string }
                otp: { type: string, minLength: 6, maxLength: 6 }
                request_id: { type: string }
                dpdp_consent: { type: boolean, description: "DPDP 2023 consent" }
      responses:
        200:
          description: Authentication successful
          content:
            application/json:
              schema:
                type: object
                properties:
                  access_token: { type: string }
                  refresh_token: { type: string }
                  expires_in: { type: integer }
                  user:
                    type: object
                    properties:
                      id: { type: string }
                      name: { type: string }
                      is_new_user: { type: boolean }
        401:
          description: Invalid OTP

  /auth/token/refresh:
    post:
      tags: [Auth]
      summary: Refresh access token
      security: []
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [refresh_token]
              properties:
                refresh_token: { type: string }
      responses:
        200:
          description: New access token
          content:
            application/json:
              schema:
                type: object
                properties:
                  access_token: { type: string }
                  expires_in: { type: integer }

  # ─── FLOW 2: CHARGER DISCOVERY ────────────────────────────────────────
  /chargers:
    get:
      tags: [Chargers]
      summary: Discover chargers near location with filters
      parameters:
        - name: lat
          in: query
          required: true
          schema: { type: number, example: 13.0827 }
        - name: lng
          in: query
          required: true
          schema: { type: number, example: 80.2707 }
        - name: radius_km
          in: query
          schema: { type: integer, default: 10, maximum: 100 }
        - name: connector_types
          in: query
          schema:
            type: array
            items:
              type: string
              enum: [CCS2, CHAdeMO, AC_TYPE_2, GB_T, BHARAT_AC, BHARAT_DC]
          style: form
          explode: false
        - name: min_power_kw
          in: query
          schema: { type: integer, minimum: 0 }
        - name: max_price_per_kwh
          in: query
          schema: { type: number }
        - name: operator
          in: query
          schema: { type: string }
        - name: status
          in: query
          schema: { type: string, enum: [available, occupied, offline] }
        - name: vehicle_type
          in: query
          schema: { type: string, enum: [car, bike, universal] }
        - name: min_volt_score
          in: query
          schema: { type: integer, minimum: 0, maximum: 100, default: 0 }
        - name: sort
          in: query
          schema: { type: string, enum: [distance, volt_score, rating, price], default: distance }
        - name: limit
          in: query
          schema: { type: integer, default: 20, maximum: 100 }
        - name: cursor
          in: query
          schema: { type: string, description: "Cursor for pagination" }
      responses:
        200:
          description: List of chargers
          content:
            application/json:
              schema:
                type: object
                properties:
                  data:
                    type: array
                    items: { $ref: '#/components/schemas/Charger' }
                  next_cursor: { type: string, nullable: true }
                  total: { type: integer }

  /chargers/{chargerId}:
    get:
      tags: [Chargers]
      summary: Get full charger details
      parameters:
        - name: chargerId
          in: path
          required: true
          schema: { type: string, format: uuid }
      responses:
        200:
          description: Charger detail
          content:
            application/json:
              schema:
                allOf:
                  - $ref: '#/components/schemas/Charger'
                  - type: object
                    properties:
                      operating_hours: { type: object }
                      amenities: { type: array, items: { type: string } }
                      photos: { type: array, items: { type: string } }
                      recent_reviews:
                        type: array
                        items:
                          type: object
                          properties:
                            id: { type: string }
                            user_name: { type: string }
                            rating: { type: integer }
                            body: { type: string }
                            tip: { type: string }
                            created_at: { type: string, format: date-time }
                      currently_charging_count: { type: integer }
                      avg_wait_minutes: { type: integer }

  # ─── FLOW 3: DEAD CHARGER REPORT ──────────────────────────────────────
  /chargers/{chargerId}/reports:
    post:
      tags: [Chargers]
      summary: Report a dead or faulty charger
      parameters:
        - name: chargerId
          in: path
          required: true
          schema: { type: string, format: uuid }
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [reason]
              properties:
                reason:
                  type: string
                  enum: [not_working, cable_damaged, app_issue, wrong_location, slow_charging, other]
                notes: { type: string, maxLength: 500 }
                photo_url: { type: string, format: uri }
      responses:
        201:
          description: Report submitted
          content:
            application/json:
              schema:
                type: object
                properties:
                  report_id: { type: string }
                  message: { type: string, example: "Report submitted. VoltScore will be updated shortly." }

  # ─── FLOW 4: SLOT BOOKING ─────────────────────────────────────────────
  /bookings:
    post:
      tags: [Bookings]
      summary: Book a charging slot
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [charger_id, connector_id, slot_start, vehicle_id]
              properties:
                charger_id: { type: string, format: uuid }
                connector_id: { type: string }
                slot_start:
                  type: string
                  format: date-time
                  description: "Must be within next 2 hours"
                vehicle_id: { type: string, format: uuid }
                add_to_calendar: { type: boolean, default: false }
      responses:
        201:
          description: Booking confirmed
          content:
            application/json:
              schema:
                type: object
                properties:
                  booking_id: { type: string, format: uuid }
                  slot_start: { type: string, format: date-time }
                  slot_end: { type: string, format: date-time }
                  queue_position: { type: integer, nullable: true }
                  confirmation_code: { type: string }
        409:
          description: Slot not available

    get:
      tags: [Bookings]
      summary: Get user's bookings
      parameters:
        - name: status
          in: query
          schema: { type: string, enum: [confirmed, completed, cancelled, upcoming] }
      responses:
        200:
          description: List of bookings

  /bookings/{bookingId}/cancel:
    post:
      tags: [Bookings]
      summary: Cancel a booking
      parameters:
        - name: bookingId
          in: path
          required: true
          schema: { type: string, format: uuid }
      requestBody:
        content:
          application/json:
            schema:
              type: object
              properties:
                reason: { type: string }
      responses:
        200:
          description: Cancelled
        409:
          description: Cannot cancel (session already started)

  # ─── FLOW 5: SESSION MANAGEMENT ───────────────────────────────────────
  /sessions:
    post:
      tags: [Sessions]
      summary: Start a charging session
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [charger_id, connector_id, payment_method]
              properties:
                charger_id: { type: string, format: uuid }
                connector_id: { type: string }
                booking_id: { type: string, format: uuid, nullable: true }
                vehicle_id: { type: string, format: uuid }
                payment_method: { type: string, enum: [upi, card, wallet, rfid] }
                soc_start: { type: integer, minimum: 0, maximum: 100 }
      responses:
        201:
          description: Session initiated
          content:
            application/json:
              schema:
                type: object
                properties:
                  session_id: { type: string, format: uuid }
                  payment_order: { type: object, description: "Razorpay order object" }
                  ocpp_status: { type: string }

  /sessions/{sessionId}:
    get:
      tags: [Sessions]
      summary: Get live session status
      parameters:
        - name: sessionId
          in: path
          required: true
          schema: { type: string, format: uuid }
      responses:
        200:
          content:
            application/json:
              schema:
                type: object
                properties:
                  session_id: { type: string }
                  status: { type: string }
                  energy_kwh: { type: number }
                  cost_so_far_inr: { type: number }
                  duration_minutes: { type: integer }
                  estimated_time_remaining_min: { type: integer, nullable: true }
                  soc_current: { type: integer, nullable: true }

  /sessions/{sessionId}/stop:
    post:
      tags: [Sessions]
      summary: Stop a charging session
      parameters:
        - name: sessionId
          in: path
          required: true
          schema: { type: string, format: uuid }
      responses:
        200:
          description: Session stopped, payment initiated
          content:
            application/json:
              schema:
                type: object
                properties:
                  session_id: { type: string }
                  energy_kwh: { type: number }
                  total_cost_inr: { type: number }
                  duration_minutes: { type: integer }
                  co2_saved_kg: { type: number }
                  payment_status: { type: string }

  # ─── FLOW 6: PAYMENT ──────────────────────────────────────────────────
  /payments/create-order:
    post:
      tags: [Payments]
      summary: Create payment order (Razorpay/crypto)
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [amount_inr, method, reference_id]
              properties:
                amount_inr: { type: number }
                method: { type: string, enum: [upi, card, netbanking, wallet, crypto] }
                reference_id: { type: string, description: "session_id or booking_id" }
                reference_type: { type: string, enum: [session, booking, wallet_topup] }
                crypto_currency:
                  type: string
                  enum: [BTC, ETH, USDT]
                  description: "Required if method=crypto"
      responses:
        200:
          description: Payment order created
          content:
            application/json:
              schema:
                type: object
                properties:
                  order_id: { type: string }
                  provider: { type: string }
                  razorpay_order: { type: object, nullable: true }
                  crypto_payment_url: { type: string, nullable: true }
                  crypto_amount: { type: number, nullable: true }
                  expires_at: { type: string, format: date-time }

  /payments/webhook/razorpay:
    post:
      tags: [Payments]
      summary: Razorpay webhook (internal — not for client use)
      security: []
      description: Webhook endpoint for Razorpay payment events. Validates X-Razorpay-Signature header.
      responses:
        200:
          description: Webhook processed

  # ─── FLOW 7: AI TRIP PLANNER ─────────────────────────────────────────
  /trips/plan:
    post:
      tags: [AI Trip Planner]
      summary: Start or continue AI trip planning conversation
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [message]
              properties:
                message: { type: string, example: "Drive from Chennai to Salem, Nexon EV 65% charge" }
                conversation_id: { type: string, format: uuid, nullable: true }
                vehicle_id: { type: string, format: uuid, nullable: true }
                voice_audio_url: { type: string, format: uri, nullable: true }
                stream: { type: boolean, default: true }
      responses:
        200:
          description: "Streaming SSE response (if stream=true) or full JSON response"
          content:
            text/event-stream:
              schema:
                type: string
                description: |
                  Server-Sent Events stream. Event types:
                  - `text_delta`: partial AI response text
                  - `tool_use`: tool being called (e.g., searching chargers)
                  - `itinerary`: structured itinerary card
                  - `map_data`: route + charger coordinates for embedded map
                  - `done`: stream complete
            application/json:
              schema:
                type: object
                properties:
                  conversation_id: { type: string }
                  response_text: { type: string }
                  itinerary: { $ref: '#/components/schemas/TripItinerary' }
                  map_data: { type: object }

  /trips/{tripId}:
    get:
      tags: [AI Trip Planner]
      summary: Get saved trip itinerary
      parameters:
        - name: tripId
          in: path
          required: true
          schema: { type: string, format: uuid }
      responses:
        200:
          description: Trip itinerary

  # ─── FLOW 8: VEHICLE MANAGEMENT ───────────────────────────────────────
  /vehicles:
    get:
      tags: [Vehicles]
      summary: Get user's vehicles
      responses:
        200:
          content:
            application/json:
              schema:
                type: object
                properties:
                  vehicles:
                    type: array
                    items:
                      type: object
                      properties:
                        id: { type: string }
                        nickname: { type: string }
                        make: { type: string }
                        model: { type: string }
                        battery_kwh: { type: number }
                        max_range_km: { type: integer }
                        connector_types: { type: array, items: { type: string } }
                        is_primary: { type: boolean }

    post:
      tags: [Vehicles]
      summary: Add a new vehicle
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [make, model, vehicle_type]
              properties:
                nickname: { type: string }
                make: { type: string }
                model: { type: string }
                year: { type: integer }
                vehicle_type: { type: string, enum: [car, bike, three_wheeler] }
                battery_kwh: { type: number }
                max_range_km: { type: integer }
                connector_types:
                  type: array
                  items: { type: string }
                registration: { type: string }
      responses:
        201:
          description: Vehicle added

  /vehicles/catalog:
    get:
      tags: [Vehicles]
      summary: Get Indian EV make/model catalog for autocomplete
      parameters:
        - name: q
          in: query
          schema: { type: string, description: "search query" }
        - name: vehicle_type
          in: query
          schema: { type: string, enum: [car, bike] }
      responses:
        200:
          content:
            application/json:
              schema:
                type: array
                items:
                  type: object
                  properties:
                    make: { type: string }
                    model: { type: string }
                    year_range: { type: string }
                    battery_kwh: { type: number }
                    max_range_km: { type: integer }
                    connector_types: { type: array, items: { type: string } }

  # ─── FLOW 9: REVIEWS ──────────────────────────────────────────────────
  /chargers/{chargerId}/reviews:
    post:
      tags: [Reviews]
      summary: Submit a charger review
      parameters:
        - name: chargerId
          in: path
          required: true
          schema: { type: string, format: uuid }
      requestBody:
        required: true
        content:
          multipart/form-data:
            schema:
              type: object
              required: [rating]
              properties:
                rating: { type: integer, minimum: 1, maximum: 5 }
                body: { type: string, maxLength: 1000 }
                tip: { type: string, maxLength: 280 }
                photos:
                  type: array
                  items: { type: string, format: binary }
                  maxItems: 5
                video: { type: string, format: binary, description: "Max 30 seconds" }
                session_id: { type: string, format: uuid }
      responses:
        201:
          description: Review submitted for moderation

    get:
      tags: [Reviews]
      summary: Get charger reviews
      parameters:
        - name: chargerId
          in: path
          required: true
          schema: { type: string, format: uuid }
        - name: sort
          in: query
          schema: { type: string, enum: [recent, rating_high, rating_low, helpful], default: recent }
        - name: limit
          in: query
          schema: { type: integer, default: 20 }
      responses:
        200:
          description: Reviews list

  # ─── FLOW 10: USER PROFILE & WALLET ───────────────────────────────────
  /users/me:
    get:
      tags: [User]
      summary: Get current user profile
      responses:
        200:
          content:
            application/json:
              schema:
                type: object
                properties:
                  id: { type: string }
                  name: { type: string }
                  phone: { type: string }
                  email: { type: string }
                  avatar_url: { type: string }
                  wallet_balance: { type: number }
                  total_sessions: { type: integer }
                  total_kwh: { type: number }
                  total_co2_saved_kg: { type: number }
                  preferred_lang: { type: string }

    patch:
      tags: [User]
      summary: Update user profile
      requestBody:
        content:
          application/json:
            schema:
              type: object
              properties:
                name: { type: string }
                email: { type: string }
                preferred_lang: { type: string }
      responses:
        200:
          description: Updated

  /users/me/wallet/topup:
    post:
      tags: [User]
      summary: Add funds to EazeCharge Wallet
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [amount_inr, payment_method]
              properties:
                amount_inr: { type: number, minimum: 100, maximum: 10000 }
                payment_method: { type: string, enum: [upi, card, netbanking] }
      responses:
        200:
          description: Wallet top-up initiated
          content:
            application/json:
              schema:
                type: object
                properties:
                  order_id: { type: string }
                  new_balance: { type: number }
                  cashback_pct: { type: number }

  /users/me/wallet/transactions:
    get:
      tags: [User]
      summary: Get wallet transaction history
      responses:
        200:
          description: Transactions list
```

---

## WebSocket Events (Socket.io)

```javascript
// CLIENT → SERVER

// Subscribe to charger real-time updates
socket.emit('subscribe:charger', { charger_id: 'uuid' })

// Join a charger's currently-charging feed
socket.emit('join:charger_feed', { charger_id: 'uuid' })

// Subscribe to own session updates
socket.emit('subscribe:session', { session_id: 'uuid' })


// SERVER → CLIENT

// Charger status changed
socket.on('charger:status_update', {
  charger_id: 'uuid',
  status: 'available' | 'occupied' | 'offline',
  available_connectors: 2,
  connectors: [...],
  volt_score: 85
})

// Session meter value update (every ~30s during charging)
socket.on('session:meter_update', {
  session_id: 'uuid',
  energy_kwh: 12.4,
  cost_so_far_inr: 223.2,
  power_kw: 48.5,
  soc_current: 67
})

// Session completed
socket.on('session:completed', {
  session_id: 'uuid',
  energy_kwh: 25.3,
  total_cost_inr: 455.4,
  duration_minutes: 42,
  co2_saved_kg: 5.2
})

// Queue notification (10min before slot)
socket.on('booking:slot_reminder', {
  booking_id: 'uuid',
  charger_name: 'Tata Power, MG Road',
  slot_start: '2026-04-15T14:30:00Z',
  minutes_away: 10
})

// Currently charging feed update
socket.on('charger:live_feed', {
  charger_id: 'uuid',
  active_sessions: [
    { user_avatar: '...', vehicle_type: 'car', started_at: '...' }
  ]
})

// VoltScore updated
socket.on('charger:volt_score_update', {
  charger_id: 'uuid',
  volt_score: 42,
  volt_score_color: 'red',
  reason: 'user_reports'
})
```
