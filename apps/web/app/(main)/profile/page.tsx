'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { motion } from 'framer-motion'
import { useQuery } from '@tanstack/react-query'
import {
  User, Settings, ChevronRight, LogOut, Zap, Leaf, Star, Car,
  Bell, Shield, CreditCard, HelpCircle, Globe,
} from 'lucide-react'
import { api } from '@/lib/api'
import { useAuthStore } from '@/store/userStore'
import type { UserStats } from '@eazecharge/shared'

interface ProfileData {
  user: {
    id: string
    name: string
    phone: string
    email?: string
    avatar?: string
    totalSessions: number
    walletBalanceInr: number
    preferredLang: string
  }
  stats: UserStats
}

const LANG_LABELS: Record<string, string> = {
  en: 'English', hi: 'हिन्दी', ta: 'தமிழ்', te: 'తెలుగు',
  kn: 'ಕನ್ನಡ', ml: 'മലയാളം', mr: 'मराठी', bn: 'বাংলা',
  gu: 'ગુજરાતી', pa: 'ਪੰਜਾਬੀ', or: 'ଓଡ଼ିଆ',
}

export default function ProfilePage() {
  const router = useRouter()
  const { user, logout } = useAuthStore()
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false)

  const { data } = useQuery({
    queryKey: ['profile'],
    queryFn: () => api.get<ProfileData>('/users/profile'),
    staleTime: 60_000,
  })

  function handleLogout() {
    logout()
    router.replace('/login')
  }

  const profile = data?.user
  const stats = data?.stats

  const menuItems = [
    {
      icon: <Car className="w-4 h-4" />, label: 'My Vehicles',
      onPress: () => router.push('/vehicles'),
    },
    {
      icon: <CreditCard className="w-4 h-4" />, label: 'EazeWallet',
      onPress: () => router.push('/wallet'),
      badge: profile ? `₹${profile.walletBalanceInr.toFixed(0)}` : undefined,
    },
    {
      icon: <Bell className="w-4 h-4" />, label: 'Notifications',
      onPress: () => router.push('/notifications'),
    },
    {
      icon: <Globe className="w-4 h-4" />, label: 'Language',
      onPress: () => router.push('/settings/language'),
      badge: LANG_LABELS[user?.preferredLang ?? 'en'],
    },
    {
      icon: <Shield className="w-4 h-4" />, label: 'Privacy & Data',
      onPress: () => router.push('/settings/privacy'),
    },
    {
      icon: <HelpCircle className="w-4 h-4" />, label: 'Help & Support',
      onPress: () => router.push('/support'),
    },
  ]

  return (
    <div className="min-h-screen bg-background pb-safe">
      {/* Header */}
      <div className="pt-safe px-4 py-6 bg-gradient-to-b from-primary/10 to-transparent">
        <div className="flex items-center gap-4">
          {/* Avatar */}
          <div className="w-16 h-16 rounded-full bg-primary/20 border-2 border-primary/40 flex items-center justify-center overflow-hidden flex-shrink-0">
            {user?.avatar ? (
              <img src={user.avatar} alt={user.name} className="w-full h-full object-cover" />
            ) : (
              <User className="w-7 h-7 text-primary" />
            )}
          </div>

          <div className="flex-1 min-w-0">
            <h1 className="text-xl font-bold truncate">{user?.name ?? 'EV Driver'}</h1>
            <div className="text-muted text-sm">{user?.phone ?? ''}</div>
            {user?.email && <div className="text-muted text-xs truncate">{user.email}</div>}
          </div>

          <button
            onClick={() => router.push('/settings')}
            className="text-muted hover:text-white p-2"
          >
            <Settings className="w-5 h-5" />
          </button>
        </div>

        {/* Quick stats */}
        <div className="grid grid-cols-3 gap-3 mt-5">
          {[
            {
              icon: <Zap className="w-4 h-4 text-primary" />,
              value: stats?.totalSessions ?? 0,
              label: 'Sessions',
            },
            {
              icon: <Leaf className="w-4 h-4 text-volt-green" />,
              value: `${(stats?.totalCo2SavedKg ?? 0).toFixed(1)} kg`,
              label: 'CO₂ Saved',
            },
            {
              icon: <Star className="w-4 h-4 text-yellow-400" />,
              value: (stats?.totalEnergyKwh ?? 0).toFixed(0),
              label: 'kWh Total',
            },
          ].map((s) => (
            <motion.div
              key={s.label}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-white/5 rounded-2xl p-3 text-center border border-white/8"
            >
              <div className="flex justify-center mb-1">{s.icon}</div>
              <div className="font-bold text-sm">{s.value}</div>
              <div className="text-muted text-[10px]">{s.label}</div>
            </motion.div>
          ))}
        </div>
      </div>

      {/* Green impact card */}
      {stats && (
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
          className="mx-4 mb-4 bg-volt-green/10 border border-volt-green/20 rounded-2xl p-4 flex items-center gap-3"
        >
          <span className="text-3xl">🌳</span>
          <div>
            <div className="font-semibold text-volt-green text-sm">
              Your green impact
            </div>
            <div className="text-muted text-xs mt-0.5">
              Equivalent to planting <span className="text-volt-green font-bold">{(stats.totalCo2SavedKg / 21).toFixed(0)} trees</span> and
              saving <span className="text-volt-green font-bold">₹{(stats.totalEnergyKwh * 8).toFixed(0)}</span> vs petrol
            </div>
          </div>
        </motion.div>
      )}

      {/* Wallet preview */}
      <motion.button
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        onClick={() => router.push('/wallet')}
        className="mx-4 mb-4 glass border border-white/10 rounded-2xl p-4 flex items-center gap-3 w-[calc(100%-2rem)]"
      >
        <div className="w-10 h-10 rounded-full bg-primary/20 border border-primary/30 flex items-center justify-center">
          <span className="text-lg">⚡</span>
        </div>
        <div className="flex-1 text-left">
          <div className="font-semibold text-sm">EazeWallet</div>
          <div className="text-muted text-xs">Quick pay for charging</div>
        </div>
        <div className="text-right">
          <div className="font-bold text-primary">₹{profile?.walletBalanceInr?.toFixed(0) ?? '0'}</div>
          <div className="text-muted text-xs">Balance</div>
        </div>
        <ChevronRight className="w-4 h-4 text-muted ml-1" />
      </motion.button>

      {/* Menu list */}
      <div className="mx-4 glass rounded-2xl overflow-hidden divide-y divide-white/8">
        {menuItems.map((item, i) => (
          <motion.button
            key={item.label}
            initial={{ opacity: 0, x: -12 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.1 + i * 0.05 }}
            onClick={item.onPress}
            className="w-full flex items-center gap-3 px-4 py-3.5 hover:bg-white/5 transition-colors"
          >
            <span className="text-muted">{item.icon}</span>
            <span className="flex-1 text-left text-sm font-medium">{item.label}</span>
            {item.badge && (
              <span className="text-xs text-muted bg-white/10 px-2 py-0.5 rounded-full">{item.badge}</span>
            )}
            <ChevronRight className="w-4 h-4 text-muted" />
          </motion.button>
        ))}
      </div>

      {/* Logout */}
      <div className="mx-4 mt-4 mb-8">
        {!showLogoutConfirm ? (
          <button
            onClick={() => setShowLogoutConfirm(true)}
            className="w-full flex items-center justify-center gap-2 text-sm text-muted hover:text-charger-occupied py-3 rounded-xl transition-colors"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        ) : (
          <div className="flex gap-3">
            <button
              onClick={() => setShowLogoutConfirm(false)}
              className="btn-ghost flex-1"
            >
              Cancel
            </button>
            <button
              onClick={handleLogout}
              className="flex-1 py-3 rounded-xl text-sm font-semibold bg-charger-occupied/20 text-charger-occupied border border-charger-occupied/30 hover:bg-charger-occupied/30 transition-all"
            >
              Sign Out
            </button>
          </div>
        )}
      </div>

      <div className="text-center text-muted text-[10px] pb-6">
        EazeCharge v1.0.0 · Made in 🇮🇳 India
      </div>
    </div>
  )
}
