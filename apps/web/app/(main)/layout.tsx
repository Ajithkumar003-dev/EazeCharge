'use client'

import { usePathname } from 'next/navigation'
import Link from 'next/link'
import { Map, Calendar, User, Zap } from 'lucide-react'
import { useSessionStore } from '@/store/sessionStore'
import { motion, AnimatePresence } from 'framer-motion'

const NAV_ITEMS = [
  { href: '/map', icon: Map, label: 'Map' },
  { href: '/bookings', icon: Calendar, label: 'Bookings' },
  { href: '/ai-planner', icon: Zap, label: 'AI Plan', special: true },
  { href: '/profile', icon: User, label: 'Profile' },
] as const

export default function MainLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const { activeSession } = useSessionStore()

  // Don't show tab bar on active session screen or summary
  const hideNav = pathname.includes('/session/')

  return (
    <div className="flex flex-col h-screen bg-background">
      <main className="flex-1 overflow-hidden relative">
        {children}
      </main>

      <AnimatePresence>
        {!hideNav && (
          <motion.nav
            initial={{ y: 80 }}
            animate={{ y: 0 }}
            exit={{ y: 80 }}
            className="glass border-t border-white/8 pb-safe"
          >
            <div className="flex items-center justify-around px-2 pt-2 pb-1">
              {NAV_ITEMS.map(({ href, icon: Icon, label, special }) => {
                const isActive = pathname === href || (href !== '/map' && pathname.startsWith(href))
                return (
                  <Link
                    key={href}
                    href={href}
                    className={`flex flex-col items-center gap-0.5 px-4 py-1.5 rounded-xl transition-all ${
                      special
                        ? isActive
                          ? 'bg-primary text-background'
                          : 'bg-primary/15 text-primary'
                        : isActive
                          ? 'text-primary'
                          : 'text-muted hover:text-white'
                    }`}
                  >
                    <Icon className={`w-5 h-5 ${special ? '' : ''}`} />
                    <span className="text-[10px] font-medium">{label}</span>
                    {isActive && !special && (
                      <motion.div
                        layoutId="nav-dot"
                        className="w-1 h-1 rounded-full bg-primary"
                        transition={{ type: 'spring', damping: 20, stiffness: 300 }}
                      />
                    )}
                  </Link>
                )
              })}
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
    </div>
  )
}
