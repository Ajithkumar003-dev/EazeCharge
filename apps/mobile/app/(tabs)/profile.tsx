import { useState } from 'react'
import {
  StyleSheet, View, Text, TouchableOpacity, ScrollView,
  Alert, Platform, Image,
} from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useQuery } from '@tanstack/react-query'
import { useRouter } from 'expo-router'
import * as Haptics from 'expo-haptics'
import { MotiView } from 'moti'
import { api } from '../lib/api'
import { useAuthStore } from '../store/userStore'
import { COLORS } from '@eazecharge/shared'

const MENU = [
  { icon: 'car-outline', label: 'My Vehicles', route: '/vehicles' },
  { icon: 'wallet-outline', label: 'EazeWallet', route: '/wallet', badge: (bal: number) => `₹${bal.toFixed(0)}` },
  { icon: 'receipt-outline', label: 'Session History', route: '/sessions' },
  { icon: 'notifications-outline', label: 'Notifications', route: '/notifications' },
  { icon: 'globe-outline', label: 'Language', route: '/settings/language' },
  { icon: 'shield-outline', label: 'Privacy & Data', route: '/settings/privacy' },
  { icon: 'help-circle-outline', label: 'Help & Support', route: '/support' },
] as const

export default function ProfileScreen() {
  const router = useRouter()
  const { user, logout } = useAuthStore()

  const { data } = useQuery({
    queryKey: ['profile'],
    queryFn: () => api.get<{ user: any; stats: any }>('/users/profile'),
    staleTime: 60_000,
  })

  const stats = data?.stats
  const walletBal = data?.user?.walletBalanceInr ?? 0

  function confirmLogout() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)
    Alert.alert(
      'Sign Out',
      'Are you sure you want to sign out?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sign Out',
          style: 'destructive',
          onPress: () => {
            logout()
            router.replace('/(auth)/login')
          },
        },
      ]
    )
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      {/* Profile header */}
      <View style={styles.profileHeader}>
        <View style={styles.avatarContainer}>
          {user?.avatar ? (
            <Image source={{ uri: user.avatar }} style={styles.avatar} />
          ) : (
            <Ionicons name="person" size={30} color={COLORS.electricBlue} />
          )}
        </View>
        <View style={styles.profileInfo}>
          <Text style={styles.name}>{user?.name ?? 'EV Driver'}</Text>
          <Text style={styles.phone}>{user?.phone ?? ''}</Text>
          {user?.email && <Text style={styles.email} numberOfLines={1}>{user.email}</Text>}
        </View>
        <TouchableOpacity style={styles.editBtn} onPress={() => router.push('/settings')}>
          <Ionicons name="settings-outline" size={20} color="#888" />
        </TouchableOpacity>
      </View>

      {/* Stats */}
      <View style={styles.statsGrid}>
        {[
          { icon: '⚡', value: stats?.totalSessions ?? 0, label: 'Sessions' },
          { icon: '🌿', value: `${(stats?.totalCo2SavedKg ?? 0).toFixed(1)}kg`, label: 'CO₂ Saved' },
          { icon: '🔋', value: `${(stats?.totalEnergyKwh ?? 0).toFixed(0)}`, label: 'kWh Total' },
        ].map((s, i) => (
          <MotiView
            key={s.label}
            from={{ opacity: 0, translateY: 12 }}
            animate={{ opacity: 1, translateY: 0 }}
            transition={{ delay: i * 80 }}
            style={styles.statCard}
          >
            <Text style={styles.statEmoji}>{s.icon}</Text>
            <Text style={styles.statValue}>{s.value}</Text>
            <Text style={styles.statLabel}>{s.label}</Text>
          </MotiView>
        ))}
      </View>

      {/* Green impact */}
      {stats && (
        <View style={styles.impactCard}>
          <Text style={styles.impactEmoji}>🌳</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.impactTitle}>Your green impact</Text>
            <Text style={styles.impactBody}>
              Equal to{' '}
              <Text style={styles.impactGreen}>{(stats.totalCo2SavedKg / 21).toFixed(0)} trees</Text>
              {' '}and saving{' '}
              <Text style={styles.impactGreen}>₹{(stats.totalEnergyKwh * 8).toFixed(0)}</Text>
              {' '}vs petrol
            </Text>
          </View>
        </View>
      )}

      {/* Menu */}
      <View style={styles.menuCard}>
        {MENU.map((item, i) => (
          <TouchableOpacity
            key={item.label}
            style={[styles.menuItem, i < MENU.length - 1 && styles.menuItemBorder]}
            onPress={() => router.push(item.route as any)}
            activeOpacity={0.7}
          >
            <View style={styles.menuIconBg}>
              <Ionicons name={item.icon as any} size={18} color={COLORS.electricBlue} />
            </View>
            <Text style={styles.menuLabel}>{item.label}</Text>
            <View style={{ flex: 1 }} />
            {item.label === 'EazeWallet' && walletBal > 0 && (
              <Text style={styles.menuBadge}>₹{walletBal.toFixed(0)}</Text>
            )}
            <Ionicons name="chevron-forward" size={16} color="#555" />
          </TouchableOpacity>
        ))}
      </View>

      {/* Logout */}
      <TouchableOpacity style={styles.logoutBtn} onPress={confirmLogout}>
        <Ionicons name="log-out-outline" size={18} color="#FF4444" />
        <Text style={styles.logoutText}>Sign Out</Text>
      </TouchableOpacity>

      <Text style={styles.version}>EazeCharge v1.0.0 · Made in 🇮🇳 India</Text>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0A0A0F' },
  content: { paddingBottom: 100 },

  profileHeader: {
    flexDirection: 'row', alignItems: 'center', gap: 14,
    paddingHorizontal: 16, paddingTop: Platform.OS === 'ios' ? 52 : 20, paddingBottom: 20,
  },
  avatarContainer: {
    width: 64, height: 64, borderRadius: 32,
    backgroundColor: 'rgba(0,212,255,0.1)',
    borderWidth: 2, borderColor: 'rgba(0,212,255,0.3)',
    alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
  },
  avatar: { width: 64, height: 64 },
  profileInfo: { flex: 1 },
  name: { color: '#fff', fontSize: 19, fontFamily: 'PlusJakartaSans_700Bold', marginBottom: 2 },
  phone: { color: '#888', fontSize: 13 },
  email: { color: '#666', fontSize: 11, marginTop: 1 },
  editBtn: {
    width: 38, height: 38, borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.06)', alignItems: 'center', justifyContent: 'center',
  },

  statsGrid: {
    flexDirection: 'row', paddingHorizontal: 16, gap: 10, marginBottom: 16,
  },
  statCard: {
    flex: 1, backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: 18, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)',
    padding: 14, alignItems: 'center', gap: 4,
  },
  statEmoji: { fontSize: 20 },
  statValue: { color: '#fff', fontSize: 16, fontFamily: 'PlusJakartaSans_700Bold' },
  statLabel: { color: '#888', fontSize: 10 },

  impactCard: {
    marginHorizontal: 16, marginBottom: 16,
    backgroundColor: 'rgba(57,255,20,0.08)',
    borderRadius: 18, borderWidth: 1, borderColor: 'rgba(57,255,20,0.2)',
    flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14,
  },
  impactEmoji: { fontSize: 32 },
  impactTitle: { color: '#39FF14', fontSize: 13, fontFamily: 'PlusJakartaSans_600SemiBold', marginBottom: 3 },
  impactBody: { color: '#888', fontSize: 12, lineHeight: 18 },
  impactGreen: { color: '#39FF14', fontFamily: 'PlusJakartaSans_700Bold' },

  menuCard: {
    marginHorizontal: 16, marginBottom: 16,
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderRadius: 18, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)',
    overflow: 'hidden',
  },
  menuItem: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: 16, paddingVertical: 14,
  },
  menuItemBorder: { borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.06)' },
  menuIconBg: {
    width: 34, height: 34, borderRadius: 10,
    backgroundColor: 'rgba(0,212,255,0.1)', alignItems: 'center', justifyContent: 'center',
  },
  menuLabel: { color: '#ddd', fontSize: 14, fontFamily: 'PlusJakartaSans_600SemiBold' },
  menuBadge: {
    backgroundColor: 'rgba(0,212,255,0.12)', color: COLORS.electricBlue,
    fontSize: 11, fontFamily: 'PlusJakartaSans_700Bold',
    paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, marginRight: 4,
  },

  logoutBtn: {
    marginHorizontal: 16, marginBottom: 12,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    paddingVertical: 14, borderRadius: 16,
    backgroundColor: 'rgba(255,68,68,0.08)',
    borderWidth: 1, borderColor: 'rgba(255,68,68,0.2)',
  },
  logoutText: { color: '#FF4444', fontSize: 14, fontFamily: 'PlusJakartaSans_600SemiBold' },

  version: { color: '#333', fontSize: 10, textAlign: 'center', marginBottom: 20 },
})
