'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { motion, AnimatePresence } from 'framer-motion'
import { MapPin, Zap, CreditCard, ChevronRight } from 'lucide-react'

const SLIDES = [
  {
    icon: '🗺️',
    emoji_bg: 'from-primary/20 to-cyan-500/10',
    title: 'Find Chargers Everywhere',
    description: 'Discover 15,000+ EV charging stations across India with real-time availability and live health scores.',
    color: 'text-primary',
  },
  {
    icon: '🤖',
    emoji_bg: 'from-volt-green/20 to-emerald-500/10',
    title: 'AI Plans Your Trip',
    description: 'Tell our AI where you\'re going — it plans your entire journey with optimal charging stops, restaurants, and activities.',
    color: 'text-volt-green',
  },
  {
    icon: '⚡',
    emoji_bg: 'from-yellow-500/20 to-orange-500/10',
    title: 'Pay Your Way',
    description: 'UPI, cards, EazeCharge Wallet with cashback, RFID, fleet billing, and even crypto payments.',
    color: 'text-yellow-400',
  },
]

export default function OnboardingPage() {
  const router = useRouter()
  const [currentSlide, setCurrentSlide] = useState(0)

  function next() {
    if (currentSlide < SLIDES.length - 1) {
      setCurrentSlide((s) => s + 1)
    } else {
      router.push('/vehicle-setup')
    }
  }

  function skip() {
    router.push('/map')
  }

  const slide = SLIDES[currentSlide]!

  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* Skip */}
      <div className="flex justify-end p-4">
        <button onClick={skip} className="text-muted text-sm hover:text-white transition-colors px-4 py-2">
          Skip
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 flex flex-col items-center justify-center px-6 pb-10">
        <AnimatePresence mode="wait">
          <motion.div
            key={currentSlide}
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -30 }}
            transition={{ duration: 0.4 }}
            className="text-center max-w-sm w-full"
          >
            {/* Illustration */}
            <div className={`w-32 h-32 rounded-3xl bg-gradient-to-br ${slide.emoji_bg} border border-white/10 mx-auto mb-8 flex items-center justify-center`}>
              <span className="text-6xl">{slide.icon}</span>
            </div>

            <h2 className="text-2xl font-bold mb-3">{slide.title}</h2>
            <p className="text-muted leading-relaxed">{slide.description}</p>
          </motion.div>
        </AnimatePresence>

        {/* Dots */}
        <div className="flex gap-2 mt-10 mb-8">
          {SLIDES.map((_, i) => (
            <button
              key={i}
              onClick={() => setCurrentSlide(i)}
              className={`rounded-full transition-all duration-300 ${
                i === currentSlide ? 'w-6 h-2 bg-primary' : 'w-2 h-2 bg-white/20'
              }`}
            />
          ))}
        </div>

        {/* CTA */}
        <button
          onClick={next}
          className="btn-primary w-full max-w-sm flex items-center justify-center gap-2"
        >
          {currentSlide === SLIDES.length - 1 ? (
            <>Set Up Your Vehicle <ChevronRight className="w-4 h-4" /></>
          ) : (
            <>Next <ChevronRight className="w-4 h-4" /></>
          )}
        </button>
      </div>
    </div>
  )
}
