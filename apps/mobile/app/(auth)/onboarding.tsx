import { useState, useRef } from 'react'
import {
  StyleSheet, View, Text, TouchableOpacity, Dimensions, FlatList, Platform,
} from 'react-native'
import { useRouter } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import * as Haptics from 'expo-haptics'
import { MotiView } from 'moti'
import { COLORS } from '@eazecharge/shared'

const { width: SCREEN_W } = Dimensions.get('window')

const SLIDES = [
  {
    emoji: '⚡',
    title: 'Find EV Chargers',
    body: 'Discover thousands of chargers across India, with real-time availability, VoltScore ratings, and connector details.',
    accent: COLORS.electricBlue,
  },
  {
    emoji: '🤖',
    title: 'AI Trip Planner',
    body: 'Tell EazeCharge AI your route — it plans optimal charging stops with restaurants and attractions for your wait.',
    accent: COLORS.voltGreen,
  },
  {
    emoji: '💳',
    title: 'Pay Your Way',
    body: 'UPI, card, EazeWallet, or crypto. Book slots in advance, earn cashback, and track your carbon savings.',
    accent: '#FFD700',
  },
]

export default function OnboardingScreen() {
  const router = useRouter()
  const [index, setIndex] = useState(0)
  const flatRef = useRef<FlatList>(null)

  function next() {
    Haptics.selectionAsync()
    if (index < SLIDES.length - 1) {
      const next = index + 1
      flatRef.current?.scrollToIndex({ index: next, animated: true })
      setIndex(next)
    } else {
      router.replace('/(tabs)/map')
    }
  }

  return (
    <View style={styles.container}>
      {/* Skip */}
      <TouchableOpacity style={styles.skip} onPress={() => router.replace('/(tabs)/map')}>
        <Text style={styles.skipText}>Skip</Text>
      </TouchableOpacity>

      <FlatList
        ref={flatRef}
        data={SLIDES}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        scrollEnabled={false}
        keyExtractor={(_, i) => String(i)}
        renderItem={({ item }) => (
          <View style={styles.slide}>
            <MotiView
              key={index}
              from={{ scale: 0.7, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: 'spring', damping: 14 }}
              style={[styles.emojiCircle, { backgroundColor: `${item.accent}20`, borderColor: `${item.accent}40` }]}
            >
              <Text style={styles.slideEmoji}>{item.emoji}</Text>
            </MotiView>
            <Text style={[styles.slideTitle, { color: item.accent }]}>{item.title}</Text>
            <Text style={styles.slideBody}>{item.body}</Text>
          </View>
        )}
      />

      {/* Dots */}
      <View style={styles.dots}>
        {SLIDES.map((_, i) => (
          <MotiView
            key={i}
            animate={{ width: i === index ? 24 : 8, backgroundColor: i === index ? COLORS.electricBlue : '#333' }}
            transition={{ type: 'timing', duration: 200 }}
            style={styles.dot}
          />
        ))}
      </View>

      {/* CTA */}
      <TouchableOpacity
        style={[styles.btn, { backgroundColor: SLIDES[index].accent }]}
        onPress={next}
        activeOpacity={0.85}
      >
        <Text style={styles.btnText}>
          {index < SLIDES.length - 1 ? 'Next →' : 'Get Started ⚡'}
        </Text>
      </TouchableOpacity>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1, backgroundColor: '#0A0A0F',
    alignItems: 'center', paddingBottom: Platform.OS === 'ios' ? 44 : 24,
  },
  skip: {
    position: 'absolute', top: Platform.OS === 'ios' ? 52 : 20, right: 20, zIndex: 10,
    paddingHorizontal: 12, paddingVertical: 6,
    backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 20,
  },
  skipText: { color: '#888', fontSize: 13 },

  slide: {
    width: SCREEN_W, alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: 40, gap: 20, paddingTop: 80,
  },
  emojiCircle: {
    width: 120, height: 120, borderRadius: 36, borderWidth: 2,
    alignItems: 'center', justifyContent: 'center',
  },
  slideEmoji: { fontSize: 52 },
  slideTitle: { fontSize: 26, fontFamily: 'PlusJakartaSans_800ExtraBold', textAlign: 'center' },
  slideBody: { color: '#888', fontSize: 15, textAlign: 'center', lineHeight: 22 },

  dots: { flexDirection: 'row', gap: 6, marginBottom: 28, marginTop: 'auto' },
  dot: { height: 8, borderRadius: 4 },

  btn: {
    paddingHorizontal: 48, paddingVertical: 16, borderRadius: 18,
    marginHorizontal: 24, width: SCREEN_W - 48,
    alignItems: 'center',
  },
  btnText: { color: '#0A0A0F', fontSize: 16, fontFamily: 'PlusJakartaSans_700Bold' },
})
