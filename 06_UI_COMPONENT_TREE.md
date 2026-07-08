# EazeCharge — UI Component Tree
## React Component Hierarchy (Web PWA + Mobile)

---

## Design Tokens

```typescript
// tokens.ts
export const COLORS = {
  electricBlue: '#00D4FF',
  voltGreen: '#39FF14',
  darkBg: '#0A0A0F',
  cardBg: '#12121A',
  cardBgGlass: 'rgba(18,18,26,0.8)',
  textPrimary: '#F0F0F5',
  textSecondary: '#8888AA',
  
  // VoltScore
  voltGreen85: '#39FF14',
  voltYellow60: '#FFD700',
  voltRed: '#FF3B30',
  
  // Status
  available: '#00C896',
  occupied: '#FF6B35',
  offline: '#555570',
  maintenance: '#FFD700',
}

export const TYPOGRAPHY = {
  fontFamily: "'Plus Jakarta Sans', 'Noto Sans', sans-serif",
  // Mobile: NativeWind + expo-font
}
```

---

## WEB (Next.js 14 — App Router)

```
app/
├── layout.tsx                    # Root layout: ThemeProvider, QueryClient, Zustand
│
├── (auth)/
│   ├── onboarding/page.tsx
│   │   └── <OnboardingFlow>
│   │       ├── <OnboardingSlide1>    # "Find chargers everywhere"
│   │       ├── <OnboardingSlide2>    # "AI plans your trip"
│   │       ├── <OnboardingSlide3>    # "Pay your way"
│   │       └── <LottiePlayer>       # Lottie animations
│   │
│   ├── login/page.tsx
│   │   └── <AuthScreen>
│   │       ├── <PhoneInput>         # E.164, auto-detect country
│   │       ├── <OTPInput>           # 6-digit, auto-focus
│   │       ├── <GoogleSignInButton>
│   │       └── <DPDPConsentCard>    # DPDP Bill 2023 consent
│   │
│   └── vehicle-setup/page.tsx
│       └── <VehicleSetupWizard>
│           ├── <VehicleTypeSelector>   # Car | Bike | 3-Wheeler tabs
│           ├── <MakeModelAutocomplete> # Combobox with Indian EV DB
│           ├── <BatteryLevelSlider>    # Initial SOC input
│           └── <ConnectorBadges>       # Auto-filled from model
│
├── (main)/
│   ├── map/page.tsx                # PRIMARY SCREEN
│   │   └── <MapScreen>             # state: useMapStore (Zustand)
│   │       ├── <MapCanvas>         # Mapbox GL JS
│   │       │   ├── <ChargerCluster>     # clustered pins
│   │       │   │   └── <ChargerPin>     # animated: pulse|static|gray
│   │       │   ├── <RoutePolyline>      # active trip route
│   │       │   └── <UserLocationDot>   # GPS pulse animation
│   │       │
│   │       ├── <TopBar>
│   │       │   ├── <SearchBar>          # with voice icon
│   │       │   ├── <FilterChips>        # scrollable: connector | power | operator
│   │       │   └── <VehicleSwitcher>    # quick-select vehicle
│   │       │
│   │       ├── <BottomDrawer>           # swipe-up sheet (Framer Motion)
│   │       │   ├── <DrawerHandle>
│   │       │   ├── collapsed view:
│   │       │   │   └── <NearbyChargersList> → <ChargerListItem> ×n
│   │       │   └── expanded view:
│   │       │       └── <ChargerDetailPanel>
│   │       │           ├── <ChargerHeroMedia>       # photos/video carousel
│   │       │           ├── <VoltScoreGauge>         # animated arc
│   │       │           ├── <StatusBadge>            # Available/Occupied/Offline
│   │       │           ├── <ConnectorGrid>          # each slot with status dot
│   │       │           ├── <PricingInfo>            # ₹/kWh, min charge
│   │       │           ├── <TabPanel tabs={['Overview','Reviews','Nearby','Directions']}>
│   │       │           │   ├── Overview:
│   │       │           │   │   ├── <OperatingHours>
│   │       │           │   │   ├── <AmenitiesBadges>
│   │       │           │   │   └── <CurrentlyChargingFeed>
│   │       │           │   ├── Reviews:
│   │       │           │   │   ├── <RatingSummary>       # stars + breakdown
│   │       │           │   │   ├── <ReviewCard> ×n       # tip highlight
│   │       │           │   │   └── <AddReviewButton>
│   │       │           │   ├── Nearby:
│   │       │           │   │   ├── <NearbyRestaurants>   # cards with rating
│   │       │           │   │   └── <NearbyAttractions>
│   │       │           │   └── Directions:
│   │       │           │       └── <NavigationOptions>   # OLA/Google/Apple Maps
│   │       │           └── <BookAndNavigateCTA>          # primary action button
│   │       │
│   │       └── <AIFloatingButton>       # bottom-right floating
│   │           └── opens → <AIChatSheet>
│   │
│   ├── ai-planner/page.tsx
│   │   └── <AIPlannerScreen>
│   │       ├── <ChatHeader>             # "EazeCharge AI" + clear button
│   │       ├── <MessageList>            # scrollable
│   │       │   ├── <UserMessage>
│   │       │   ├── <AIMessage>
│   │       │   │   ├── <ToolUseIndicator>   # "Finding chargers..." spinner
│   │       │   │   ├── <StreamingText>      # typewriter effect
│   │       │   │   └── <ItineraryCard>      # rich structured response
│   │       │   │       ├── <TripSummaryBar>     # distance, time, cost, CO2
│   │       │   │       ├── <EmbeddedMiniMap>    # Mapbox with route + stops
│   │       │   │       └── <StopCard> ×n
│   │       │   │           ├── <ChargerSummary>
│   │       │   │           ├── <SOCTimeline>     # battery at arrive/depart
│   │       │   │           ├── <ChargeCostEstimate>
│   │       │   │           ├── <RestaurantChips>
│   │       │   │           └── <AttractionChips>
│   │       │   └── <SuggestedPromptChips>   # for new users
│   │       │
│   │       ├── <ChatInputBar>
│   │       │   ├── <TextInput>
│   │       │   ├── <VoiceButton>        # Whisper API trigger
│   │       │   │   └── <WaveformAnimation>
│   │       │   └── <SendButton>
│   │       └── <ConversationContextBadge>  # shows active vehicle
│   │
│   ├── session/[id]/page.tsx
│   │   └── <ActiveSessionScreen>
│   │       ├── <SessionHeader>          # charger name + connector
│   │       ├── <ChargingAnimation>      # animated lightning bolt
│   │       ├── <SOCRing>                # circular battery indicator
│   │       ├── <LiveMetrics>
│   │       │   ├── <MetricCard label="kWh">
│   │       │   ├── <MetricCard label="Cost">
│   │       │   ├── <MetricCard label="Time">
│   │       │   └── <MetricCard label="Power kW">
│   │       ├── <EstimatedCompletion>
│   │       ├── <CO2SavedBadge>          # live CO2 counter
│   │       └── <StopSessionButton>      # with confirmation modal
│   │
│   ├── session/[id]/summary/page.tsx
│   │   └── <SessionSummaryScreen>
│   │       ├── <ConfettiAnimation>      # on first session
│   │       ├── <SummaryCard>
│   │       │   ├── energy, cost, duration, CO2
│   │       │   └── <ShareableCard>      # generates OG image
│   │       ├── <RateSessionCTA>
│   │       └── <NavigateHomeButton>
│   │
│   ├── bookings/page.tsx
│   │   └── <BookingsScreen>
│   │       ├── <UpcomingBookings>       # confirmed slots
│   │       ├── <QueueStatus>            # virtual queue position
│   │       └── <PastBookings>
│   │
│   ├── profile/page.tsx
│   │   └── <ProfileScreen>
│   │       ├── <UserAvatar + Name>
│   │       ├── <WalletCard>             # balance + cashback
│   │       ├── <StatsRow>               # sessions, kWh, CO2
│   │       ├── <VehicleList>
│   │       │   ├── <VehicleCard> ×n
│   │       │   └── <AddVehicleButton>
│   │       ├── <GreenImpactCard>        # shareable CO2 report
│   │       ├── <SettingsSection>
│   │       │   ├── Language, Notifications, RFID, Privacy
│   │       └── <EmergencyAssistButton>  # SOS
│   │
│   └── operator/
│       └── dashboard/page.tsx
│           └── <OperatorDashboard>
│               ├── <RevenueChart>
│               ├── <ChargerHealthGrid>
│               ├── <FaultAlerts>
│               └── <PricingControl>
│
├── components/
│   ├── map/
│   │   ├── ChargerPin.tsx          # SVG pin with pulse animation
│   │   ├── ChargerCluster.tsx      # mapbox cluster layer
│   │   ├── VoltScoreGauge.tsx      # SVG arc gauge
│   │   └── RoutePolyline.tsx
│   │
│   ├── charger/
│   │   ├── ChargerListItem.tsx     # compact list card
│   │   ├── ConnectorBadge.tsx      # CCS2 | AC | etc with color
│   │   ├── StatusBadge.tsx         # Available | Occupied | Offline
│   │   └── ChargerCardGlass.tsx    # glassmorphism overlay card
│   │
│   ├── ai/
│   │   ├── ItineraryCard.tsx
│   │   ├── StopCard.tsx
│   │   ├── EmbeddedMiniMap.tsx
│   │   ├── StreamingText.tsx       # typewriter animation
│   │   └── SuggestedPromptChips.tsx
│   │
│   ├── session/
│   │   ├── ChargingAnimation.tsx   # Framer Motion lightning
│   │   ├── SOCRing.tsx             # animated radial progress
│   │   └── SessionSummaryCard.tsx
│   │
│   ├── ui/                         # shadcn/ui extensions
│   │   ├── BottomDrawer.tsx        # Framer Motion sheet
│   │   ├── GlassCard.tsx           # backdrop-blur card
│   │   ├── TabPanel.tsx
│   │   └── ConfettiEffect.tsx
│   │
│   └── shared/
│       ├── VehicleSwitcher.tsx
│       ├── LanguagePicker.tsx      # i18n selector
│       └── EmergencyAssistButton.tsx
│
└── store/
    ├── mapStore.ts                 # Zustand: map viewport, selected charger, filters
    ├── sessionStore.ts             # active session state
    ├── userStore.ts                # user + vehicle + wallet
    └── tripStore.ts                # AI trip conversation state
```

---

## MOBILE (React Native + Expo)

```
app/                               # Expo Router file-based navigation
├── _layout.tsx                    # Root: Stack + auth gate
│
├── (auth)/
│   ├── index.tsx                  # Splash → Onboarding/Login
│   ├── onboarding.tsx
│   │   └── <OnboardingFlow>       # Same 3 slides, Lottie (expo-lottie)
│   ├── login.tsx
│   │   └── <AuthScreen>           # Same as web, RN TextInput
│   └── vehicle-setup.tsx
│       └── <VehicleSetupWizard>
│
├── (tabs)/
│   ├── _layout.tsx                # Bottom tab bar (Expo Router + RN)
│   │   # Tabs: Map | AI Planner | Sessions | Bookings | Profile
│   │
│   ├── map.tsx                    # PRIMARY SCREEN
│   │   └── <MapScreen>
│   │       ├── <MapView>          # react-native-maps + Mapbox
│   │       │   ├── <ChargerMarker> ×n
│   │       │   │   └── custom SVG pins with Reanimated pulse
│   │       │   └── <UserMarker>
│   │       │
│   │       ├── <SearchBar>        # RN TextInput with shadow
│   │       ├── <FilterScrollView> # horizontal chip scroll
│   │       │
│   │       └── <BottomSheet>      # @gorhom/bottom-sheet
│   │           # States: COLLAPSED | HALF | FULL
│   │           ├── collapsed:  <NearbyChargerListRN>
│   │           └── full:       <ChargerDetailScrollView>
│   │               ├── <ChargerHeroCarousel>    # RN FlatList paging
│   │               ├── <VoltScoreGaugeRN>       # Reanimated SVG
│   │               ├── <ConnectorGridRN>
│   │               ├── <TabViewRN>              # react-native-tab-view
│   │               └── <BookAndNavigateCTA>     # with haptic feedback
│   │
│   ├── ai.tsx
│   │   └── <AIPlannerScreenRN>
│   │       ├── <FlatList inverted>  # chat messages
│   │       │   └── <MessageBubble>
│   │       │       └── <ItineraryCardRN>       # ScrollView with stops
│   │       └── <InputBar>
│   │           ├── <TextInput multiline>
│   │           └── <VoiceButton>  # expo-av recording
│   │
│   ├── sessions.tsx
│   │   ├── active session → <ActiveSessionRN>
│   │   │   ├── <AnimatedLightningRN>  # Reanimated
│   │   │   ├── <SOCRingRN>
│   │   │   └── <LiveMetricsGrid>
│   │   └── history → <SessionHistoryList>
│   │
│   ├── bookings.tsx
│   │   └── same structure as web
│   │
│   └── profile.tsx
│       └── same structure as web
│
├── charger/[id].tsx               # Deep-link target: eazecharge://charger/UUID
│   └── <ChargerDetailModal>       # Full-screen modal
│
├── session/[id]/active.tsx        # Live session screen
├── session/[id]/summary.tsx       # Post-session summary
│
└── components/
    ├── map/
    │   ├── ChargerMarkerRN.tsx    # Animated.View SVG pin
    │   └── VoltScoreGaugeRN.tsx  # Reanimated + SVG
    │
    ├── charger/
    │   ├── ConnectorBadgeRN.tsx
    │   └── ChargerListItemRN.tsx
    │
    ├── session/
    │   ├── AnimatedLightningRN.tsx  # Reanimated 3 worklet
    │   └── SOCRingRN.tsx
    │
    └── shared/
        ├── HapticButton.tsx       # expo-haptics on press
        ├── LanguagePicker.tsx
        └── EmergencyAssistButtonRN.tsx

```

---

## State Management (Zustand Stores)

```typescript
// mapStore.ts
interface MapStore {
  viewport: { lat: number; lng: number; zoom: number }
  selectedChargerId: string | null
  filters: FilterState
  chargers: Charger[]
  setViewport: (v: Viewport) => void
  selectCharger: (id: string | null) => void
  setFilters: (f: Partial<FilterState>) => void
  updateChargerStatus: (id: string, status: ChargerStatus) => void  // called by Socket.io
}

// sessionStore.ts
interface SessionStore {
  activeSession: Session | null
  sessionMetrics: { energy_kwh: number; cost_inr: number; power_kw: number }
  startSession: (sessionId: string) => void
  updateMetrics: (metrics: SessionMetrics) => void  // called by Socket.io
  endSession: () => void
}

// tripStore.ts
interface TripStore {
  conversationId: string | null
  messages: ChatMessage[]
  activeItinerary: TripItinerary | null
  isStreaming: boolean
  sendMessage: (text: string) => Promise<void>
  clearConversation: () => void
}
```

---

## Key Animations Spec

| Animation | Library | Trigger | Duration |
|---|---|---|---|
| Charger pin pulse (available) | Framer Motion / Reanimated | continuous | 2s loop |
| Bottom drawer swipe | Framer Motion / `@gorhom/bottom-sheet` | gesture | spring |
| VoltScore gauge fill | Framer Motion `animate` | on mount | 1.2s ease-out |
| Streaming text typewriter | `useEffect` + `useState` | SSE delta | char by char |
| Lightning bolt (charging) | Reanimated worklet | active session | 0.8s loop |
| SOC ring progress | Reanimated `withTiming` | meter update | 0.5s |
| Confetti (first session) | `react-native-confetti-cannon` | session complete | one-shot |
| Charger pin → cluster | Mapbox layer transition | zoom change | 300ms |
