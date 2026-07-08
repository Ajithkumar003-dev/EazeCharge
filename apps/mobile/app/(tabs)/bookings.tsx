import { useState } from 'react'
import {
  StyleSheet, View, Text, TouchableOpacity, ScrollView, ActivityIndicator, Platform,
} from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useRouter } from 'expo-router'
import * as Haptics from 'expo-haptics'
import { MotiView } from 'moti'
import { api } from '../lib/api'
import { COLORS } from '@eazecharge/shared'
import type { Booking } from '@eazecharge/shared'

const TABS = ['Upcoming', 'Past'] as const
type Tab = (typeof TABS)[number]

function BookingCard({ booking, onCancel }: { booking: Booking; onCancel: () => void }) {
  const router = useRouter()
  const slotDate = new Date(booking.slotStart)
  const isUpcoming = ['confirmed', 'pending'].includes(booking.status)

  const statusColor = {
    confirmed: COLORS.voltGreen,
    pending: '#FFD700',
    cancelled: '#FF4444',
    completed: COLORS.electricBlue,
    no_show: '#FF6B35',
  }[booking.status] ?? '#888'

  return (
    <MotiView
      from={{ opacity: 0, translateY: 10 }}
      animate={{ opacity: 1, translateY: 0 }}
      style={styles.card}
    >
      <View style={[styles.cardAccent, { backgroundColor: statusColor }]} />
      <View style={styles.cardContent}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardTitle} numberOfLines={1}>{booking.chargerName}</Text>
          <View style={[styles.badge, { backgroundColor: `${statusColor}20` }]}>
            <Text style={[styles.badgeText, { color: statusColor }]}>
              {booking.status.replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase())}
            </Text>
          </View>
        </View>

        <Text style={styles.cardAddress} numberOfLines={1}>{booking.chargerAddress}</Text>

        <View style={styles.cardMeta}>
          <View style={styles.metaItem}>
            <Ionicons name="calendar-outline" size={13} color="#888" />
            <Text style={styles.metaText}>
              {slotDate.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
            </Text>
          </View>
          <View style={styles.metaItem}>
            <Ionicons name="time-outline" size={13} color="#888" />
            <Text style={styles.metaText}>
              {slotDate.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
              {' · '}{booking.slotDurationMin}min
            </Text>
          </View>
          <View style={styles.metaItem}>
            <Text style={styles.metaText}>#{booking.confirmationCode}</Text>
          </View>
        </View>

        {booking.queuePosition && booking.queuePosition > 1 && (
          <View style={styles.queueBadge}>
            <Text style={styles.queueText}>⏳ Queue position #{booking.queuePosition}</Text>
          </View>
        )}

        {isUpcoming && (
          <View style={styles.cardActions}>
            <TouchableOpacity
              style={styles.btnGhost}
              onPress={() => router.push(`/charger/${booking.chargerId}`)}
            >
              <Text style={styles.btnGhostText}>View Charger</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.btnCancel} onPress={onCancel}>
              <Ionicons name="close" size={14} color="#FF6B35" />
              <Text style={styles.btnCancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    </MotiView>
  )
}

export default function BookingsScreen() {
  const [activeTab, setActiveTab] = useState<Tab>('Upcoming')
  const queryClient = useQueryClient()

  const { data: bookings = [], isLoading } = useQuery({
    queryKey: ['bookings'],
    queryFn: () => api.get<Booking[]>('/bookings'),
    staleTime: 30_000,
  })

  const cancelMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/bookings/${id}`),
    onSuccess: () => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      queryClient.invalidateQueries({ queryKey: ['bookings'] })
    },
  })

  const upcoming = bookings.filter(b => ['confirmed', 'pending'].includes(b.status))
  const past = bookings.filter(b => ['completed', 'cancelled', 'no_show'].includes(b.status))
  const displayed = activeTab === 'Upcoming' ? upcoming : past

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>My Bookings</Text>
        {upcoming.length > 0 && (
          <View style={styles.countBadge}>
            <Text style={styles.countBadgeText}>{upcoming.length}</Text>
          </View>
        )}
      </View>

      {/* Tabs */}
      <View style={styles.tabs}>
        {TABS.map((tab) => (
          <TouchableOpacity
            key={tab}
            style={[styles.tab, activeTab === tab && styles.tabActive]}
            onPress={() => setActiveTab(tab)}
          >
            <Text style={[styles.tabText, activeTab === tab && styles.tabTextActive]}>
              {tab}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* List */}
      {isLoading ? (
        <View style={styles.loadingCenter}>
          <ActivityIndicator size="large" color={COLORS.electricBlue} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
        >
          {displayed.length === 0 ? (
            <View style={styles.empty}>
              <Text style={styles.emptyEmoji}>{activeTab === 'Upcoming' ? '📅' : '📋'}</Text>
              <Text style={styles.emptyTitle}>
                {activeTab === 'Upcoming' ? 'No upcoming bookings' : 'No past bookings'}
              </Text>
              <Text style={styles.emptySubtitle}>
                {activeTab === 'Upcoming'
                  ? 'Book a slot from the map!'
                  : 'Your history will appear here.'}
              </Text>
            </View>
          ) : (
            displayed.map(b => (
              <BookingCard
                key={b.id}
                booking={b}
                onCancel={() => cancelMutation.mutate(b.id)}
              />
            ))
          )}
        </ScrollView>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0A0A0F' },
  header: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingHorizontal: 16, paddingTop: Platform.OS === 'ios' ? 52 : 20, paddingBottom: 12,
  },
  headerTitle: { color: '#fff', fontSize: 22, fontFamily: 'PlusJakartaSans_800ExtraBold', flex: 1 },
  countBadge: {
    backgroundColor: COLORS.electricBlue, borderRadius: 10, minWidth: 22, height: 22,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6,
  },
  countBadgeText: { color: '#0A0A0F', fontSize: 12, fontFamily: 'PlusJakartaSans_700Bold' },

  tabs: {
    flexDirection: 'row', gap: 8, paddingHorizontal: 16, marginBottom: 12,
  },
  tab: {
    flex: 1, paddingVertical: 10, borderRadius: 12, alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
  tabActive: { backgroundColor: 'rgba(0,212,255,0.15)' },
  tabText: { color: '#888', fontSize: 13, fontFamily: 'PlusJakartaSans_600SemiBold' },
  tabTextActive: { color: COLORS.electricBlue },

  list: { paddingHorizontal: 16, paddingBottom: 100, gap: 12 },

  card: {
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: 18, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)',
    overflow: 'hidden', flexDirection: 'row',
  },
  cardAccent: { width: 4, alignSelf: 'stretch' },
  cardContent: { flex: 1, padding: 14, gap: 6 },
  cardHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  cardTitle: { color: '#fff', fontSize: 14, fontFamily: 'PlusJakartaSans_700Bold', flex: 1 },
  badge: { borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2 },
  badgeText: { fontSize: 10, fontFamily: 'PlusJakartaSans_600SemiBold' },
  cardAddress: { color: '#888', fontSize: 12 },
  cardMeta: { flexDirection: 'row', gap: 12, flexWrap: 'wrap', marginTop: 2 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaText: { color: '#aaa', fontSize: 11 },
  queueBadge: {
    backgroundColor: 'rgba(255,215,0,0.1)', borderRadius: 8,
    paddingHorizontal: 10, paddingVertical: 4,
  },
  queueText: { color: '#FFD700', fontSize: 11 },
  cardActions: { flexDirection: 'row', gap: 8, marginTop: 4 },
  btnGhost: {
    flex: 1, height: 34, borderRadius: 10,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center', justifyContent: 'center',
  },
  btnGhostText: { color: '#ccc', fontSize: 12, fontFamily: 'PlusJakartaSans_600SemiBold' },
  btnCancel: {
    flex: 1, height: 34, borderRadius: 10,
    borderWidth: 1, borderColor: 'rgba(255,107,53,0.3)',
    backgroundColor: 'rgba(255,107,53,0.1)',
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4,
  },
  btnCancelText: { color: '#FF6B35', fontSize: 12, fontFamily: 'PlusJakartaSans_600SemiBold' },

  loadingCenter: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  empty: { alignItems: 'center', paddingTop: 60 },
  emptyEmoji: { fontSize: 48, marginBottom: 12 },
  emptyTitle: { color: '#fff', fontSize: 16, fontFamily: 'PlusJakartaSans_700Bold', marginBottom: 6 },
  emptySubtitle: { color: '#888', fontSize: 13, textAlign: 'center' },
})
