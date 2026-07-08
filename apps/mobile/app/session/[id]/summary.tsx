import { useState } from 'react'
import {
  StyleSheet, View, Text, TouchableOpacity, ScrollView, Platform,
} from 'react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { useQuery, useMutation } from '@tanstack/react-query'
import * as Haptics from 'expo-haptics'
import { MotiView } from 'moti'
import { api } from '../../lib/api'
import { COLORS } from '@eazecharge/shared'
import type { SessionSummary } from '@eazecharge/shared'

function StarRow({ rating, onChange }: { rating: number; onChange: (v: number) => void }) {
  return (
    <View style={styles.stars}>
      {[1, 2, 3, 4, 5].map((v) => (
        <TouchableOpacity key={v} onPress={() => { Haptics.selectionAsync(); onChange(v) }}>
          <Ionicons
            name={v <= rating ? 'star' : 'star-outline'}
            size={32}
            color={v <= rating ? '#FFD700' : '#444'}
          />
        </TouchableOpacity>
      ))}
    </View>
  )
}

export default function SessionSummaryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const router = useRouter()
  const [rating, setRating] = useState(0)
  const [body, setBody] = useState('')
  const [tip, setTip] = useState('')
  const [submitted, setSubmitted] = useState(false)

  const { data: summary } = useQuery({
    queryKey: ['session-summary', id],
    queryFn: () => api.get<SessionSummary>(`/sessions/${id}/summary`),
    staleTime: Infinity,
  })

  const reviewMutation = useMutation({
    mutationFn: () => api.post('/reviews', {
      chargerId: summary?.chargerId,
      sessionId: id,
      rating,
      body,
      tips: tip,
    }),
    onSuccess: () => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      setSubmitted(true)
    },
  })

  if (!summary) {
    return (
      <View style={styles.loading}>
        <Ionicons name="flash" size={40} color={COLORS.electricBlue} />
      </View>
    )
  }

  const co2Saved = summary.energyKwh * 0.82

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Header */}
      <View style={styles.heroSection}>
        <MotiView
          from={{ scale: 0, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', damping: 14 }}
        >
          <Ionicons name="checkmark-circle" size={72} color={COLORS.voltGreen} />
        </MotiView>
        <Text style={styles.heroTitle}>Session Complete! ⚡</Text>
        <Text style={styles.heroSub}>{summary.chargerName}</Text>
      </View>

      {/* Stats */}
      <View style={styles.statsGrid}>
        {[
          { emoji: '⚡', value: `${summary.energyKwh.toFixed(2)} kWh`, label: 'Energy Added' },
          { emoji: '💰', value: `₹${summary.totalCostInr.toFixed(0)}`, label: 'Total Cost' },
          { emoji: '⏱', value: `${summary.durationMin} min`, label: 'Duration' },
          { emoji: '🌿', value: `${co2Saved.toFixed(2)} kg`, label: 'CO₂ Saved' },
        ].map((s, i) => (
          <MotiView
            key={s.label}
            from={{ opacity: 0, translateY: 12 }}
            animate={{ opacity: 1, translateY: 0 }}
            transition={{ delay: i * 80 }}
            style={styles.statCard}
          >
            <Text style={styles.statEmoji}>{s.emoji}</Text>
            <Text style={styles.statValue}>{s.value}</Text>
            <Text style={styles.statLabel}>{s.label}</Text>
          </MotiView>
        ))}
      </View>

      {/* SOC bar */}
      <View style={styles.socBar}>
        <Text style={styles.socBarLabel}>Battery charged</Text>
        <View style={styles.socBarRow}>
          <Text style={[styles.socNum, { color: '#FF6B35' }]}>🔋 {summary.startSoc}%</Text>
          <View style={styles.socTrack}>
            <MotiView
              from={{ width: `${summary.startSoc}%` as any }}
              animate={{ width: `${summary.endSoc}%` as any }}
              transition={{ type: 'timing', duration: 1200, delay: 300 }}
              style={styles.socFill}
            />
          </View>
          <Text style={[styles.socNum, { color: COLORS.voltGreen }]}>{summary.endSoc}% 🔋</Text>
        </View>
      </View>

      {/* Cashback */}
      {summary.cashbackEarned > 0 && (
        <MotiView
          from={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 500 }}
          style={styles.cashback}
        >
          <Text style={styles.cashbackEmoji}>🎉</Text>
          <View>
            <Text style={styles.cashbackTitle}>₹{summary.cashbackEarned.toFixed(0)} Cashback Earned!</Text>
            <Text style={styles.cashbackSub}>Added to your EazeWallet</Text>
          </View>
        </MotiView>
      )}

      {/* Review */}
      <View style={styles.reviewCard}>
        {submitted ? (
          <View style={styles.reviewDone}>
            <Ionicons name="checkmark-circle" size={32} color={COLORS.voltGreen} />
            <Text style={styles.reviewDoneTitle}>Thanks for your review!</Text>
            <Text style={styles.reviewDoneSub}>Helps the EazeCharge community.</Text>
          </View>
        ) : (
          <>
            <Text style={styles.reviewTitle}>Rate this charger</Text>
            <StarRow rating={rating} onChange={setRating} />
            {rating > 0 && (
              <MotiView
                from={{ opacity: 0, translateY: 10 }}
                animate={{ opacity: 1, translateY: 0 }}
                style={{ gap: 10, marginTop: 8 }}
              >
                <View style={styles.textInput}>
                  <Text style={styles.textInputPlaceholder}>How was your experience? (optional)</Text>
                </View>
                <View style={styles.textInput}>
                  <Text style={styles.textInputPlaceholder}>💡 Tip for other drivers (optional)</Text>
                </View>
                <TouchableOpacity
                  style={styles.btnPrimary}
                  onPress={() => reviewMutation.mutate()}
                  disabled={reviewMutation.isPending}
                >
                  <Text style={styles.btnPrimaryText}>
                    {reviewMutation.isPending ? 'Submitting...' : 'Submit Review'}
                  </Text>
                </TouchableOpacity>
              </MotiView>
            )}
          </>
        )}
      </View>

      {/* CTA */}
      <View style={styles.cta}>
        <TouchableOpacity style={styles.btnPrimary} onPress={() => router.replace('/(tabs)/map')}>
          <Ionicons name="map-outline" size={16} color="#0A0A0F" />
          <Text style={styles.btnPrimaryText}>Back to Map</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.btnGhost} onPress={() => router.push('/(tabs)/profile')}>
          <Text style={styles.btnGhostText}>View History</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0A0A0F' },
  content: { paddingBottom: 40 },
  loading: { flex: 1, backgroundColor: '#0A0A0F', alignItems: 'center', justifyContent: 'center' },

  heroSection: {
    alignItems: 'center', paddingTop: Platform.OS === 'ios' ? 60 : 32,
    paddingBottom: 24, paddingHorizontal: 24,
    backgroundColor: 'rgba(57,255,20,0.05)',
  },
  heroTitle: { color: '#fff', fontSize: 22, fontFamily: 'PlusJakartaSans_800ExtraBold', marginTop: 12, marginBottom: 4 },
  heroSub: { color: '#888', fontSize: 13 },

  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', padding: 12, gap: 10 },
  statCard: {
    width: '46%', backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: 18, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)',
    padding: 14, alignItems: 'center', gap: 4,
    marginHorizontal: '2%',
  },
  statEmoji: { fontSize: 22 },
  statValue: { color: '#fff', fontSize: 17, fontFamily: 'PlusJakartaSans_700Bold' },
  statLabel: { color: '#888', fontSize: 11 },

  socBar: {
    marginHorizontal: 16, backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: 18, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)',
    padding: 14, marginBottom: 14,
  },
  socBarLabel: { color: '#888', fontSize: 11, marginBottom: 8 },
  socBarRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  socTrack: { flex: 1, height: 10, backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 6, overflow: 'hidden' },
  socFill: { height: '100%', backgroundColor: COLORS.voltGreen, borderRadius: 6 },
  socNum: { fontSize: 13, fontFamily: 'PlusJakartaSans_600SemiBold' },

  cashback: {
    marginHorizontal: 16, backgroundColor: 'rgba(57,255,20,0.08)',
    borderRadius: 18, borderWidth: 1, borderColor: 'rgba(57,255,20,0.2)',
    flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, marginBottom: 14,
  },
  cashbackEmoji: { fontSize: 30 },
  cashbackTitle: { color: COLORS.voltGreen, fontSize: 14, fontFamily: 'PlusJakartaSans_700Bold' },
  cashbackSub: { color: '#888', fontSize: 11, marginTop: 2 },

  reviewCard: {
    marginHorizontal: 16, backgroundColor: 'rgba(255,255,255,0.04)',
    borderRadius: 18, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)',
    padding: 16, marginBottom: 16,
  },
  reviewTitle: { color: '#fff', fontSize: 14, fontFamily: 'PlusJakartaSans_700Bold', marginBottom: 12 },
  stars: { flexDirection: 'row', gap: 8, marginBottom: 4 },
  textInput: {
    backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: 12,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)',
    padding: 12,
  },
  textInputPlaceholder: { color: '#555', fontSize: 13 },
  reviewDone: { alignItems: 'center', paddingVertical: 16, gap: 8 },
  reviewDoneTitle: { color: '#fff', fontSize: 15, fontFamily: 'PlusJakartaSans_700Bold' },
  reviewDoneSub: { color: '#888', fontSize: 12 },

  cta: { paddingHorizontal: 16, gap: 10 },
  btnPrimary: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: COLORS.electricBlue, borderRadius: 16, paddingVertical: 14,
  },
  btnPrimaryText: { color: '#0A0A0F', fontSize: 14, fontFamily: 'PlusJakartaSans_700Bold' },
  btnGhost: {
    alignItems: 'center', justifyContent: 'center',
    borderRadius: 16, paddingVertical: 12,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)',
  },
  btnGhostText: { color: '#888', fontSize: 13, fontFamily: 'PlusJakartaSans_600SemiBold' },
})
