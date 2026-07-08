'use client'

import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { motion } from 'framer-motion'
import { useQuery, useMutation } from '@tanstack/react-query'
import { CheckCircle2, Star, Zap, Leaf, Clock, IndianRupee } from 'lucide-react'
import { api } from '@/lib/api'
import type { SessionSummary } from '@eazecharge/shared'

function StarRating({ rating, onChange }: { rating: number; onChange: (v: number) => void }) {
  const [hover, setHover] = useState(0)
  return (
    <div className="flex gap-1">
      {[1, 2, 3, 4, 5].map((v) => (
        <button
          key={v}
          onMouseEnter={() => setHover(v)}
          onMouseLeave={() => setHover(0)}
          onClick={() => onChange(v)}
        >
          <Star
            className={`w-8 h-8 transition-colors ${
              v <= (hover || rating)
                ? 'text-yellow-400 fill-yellow-400'
                : 'text-white/20'
            }`}
          />
        </button>
      ))}
    </div>
  )
}

export default function SessionSummaryPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const [rating, setRating] = useState(0)
  const [review, setReview] = useState('')
  const [tip, setTip] = useState('')
  const [submitted, setSubmitted] = useState(false)

  const { data: summary } = useQuery({
    queryKey: ['session-summary', id],
    queryFn: () => api.get<SessionSummary>(`/sessions/${id}/summary`),
    staleTime: Infinity,
  })

  const reviewMutation = useMutation({
    mutationFn: () =>
      api.post('/reviews', {
        chargerId: summary?.chargerId,
        sessionId: id,
        rating,
        body: review,
        tips: tip,
      }),
    onSuccess: () => setSubmitted(true),
  })

  if (!summary) {
    return (
      <div className="h-screen flex items-center justify-center bg-background">
        <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  const co2Saved = summary.energyKwh * 0.82  // SESSION.CO2_KG_PER_KWH

  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* Confetti-style header */}
      <div className="pt-safe px-4 py-8 bg-gradient-to-b from-primary/10 to-transparent relative overflow-hidden">
        <motion.div
          initial={{ scale: 0, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', damping: 15, delay: 0.1 }}
          className="flex flex-col items-center text-center"
        >
          <motion.div
            animate={{ rotate: [0, 360] }}
            transition={{ duration: 0.6, delay: 0.2 }}
          >
            <CheckCircle2 className="w-16 h-16 text-charger-available mb-3" />
          </motion.div>
          <h1 className="text-2xl font-black mb-1">Session Complete! ⚡</h1>
          <p className="text-muted text-sm">{summary.chargerName}</p>
        </motion.div>

        {/* Floating emoji particles */}
        {['⚡', '🌿', '⚡', '🔋'].map((emoji, i) => (
          <motion.div
            key={i}
            className="absolute text-2xl pointer-events-none"
            style={{ left: `${10 + i * 25}%`, top: '20%' }}
            animate={{ y: [-10, -40, -10], opacity: [0, 1, 0] }}
            transition={{ repeat: Infinity, duration: 2, delay: i * 0.4 }}
          >
            {emoji}
          </motion.div>
        ))}
      </div>

      <div className="flex-1 px-4 py-4 space-y-4 max-w-sm mx-auto w-full">
        {/* Stats grid */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="grid grid-cols-2 gap-3"
        >
          {[
            { icon: <Zap className="w-5 h-5 text-primary" />, value: `${summary.energyKwh.toFixed(2)} kWh`, label: 'Energy Added' },
            { icon: <IndianRupee className="w-5 h-5 text-volt-green" />, value: `₹${summary.totalCostInr.toFixed(0)}`, label: 'Total Cost' },
            { icon: <Clock className="w-5 h-5 text-muted" />, value: `${summary.durationMin} min`, label: 'Duration' },
            { icon: <Leaf className="w-5 h-5 text-volt-green" />, value: `${co2Saved.toFixed(2)} kg`, label: 'CO₂ Saved' },
          ].map((stat) => (
            <div key={stat.label} className="glass-card flex flex-col gap-2 p-4 rounded-2xl">
              {stat.icon}
              <div className="font-bold text-lg">{stat.value}</div>
              <div className="text-muted text-xs">{stat.label}</div>
            </div>
          ))}
        </motion.div>

        {/* SOC delta */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="glass rounded-2xl p-4"
        >
          <div className="text-xs text-muted mb-2 font-medium">Battery charged</div>
          <div className="flex items-center gap-3">
            <div className="text-lg font-bold text-charger-occupied">🔋 {summary.startSoc}%</div>
            <div className="flex-1 h-3 bg-white/10 rounded-full overflow-hidden">
              <motion.div
                initial={{ width: `${summary.startSoc}%` }}
                animate={{ width: `${summary.endSoc}%` }}
                transition={{ duration: 1.5, delay: 0.5 }}
                className="h-full bg-gradient-to-r from-charger-occupied to-charger-available rounded-full"
              />
            </div>
            <div className="text-lg font-bold text-charger-available">{summary.endSoc}% 🔋</div>
          </div>
        </motion.div>

        {/* Cashback / wallet */}
        {summary.cashbackEarned > 0 && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.4 }}
            className="flex items-center gap-3 bg-volt-green/10 border border-volt-green/20 rounded-2xl p-4"
          >
            <span className="text-2xl">🎉</span>
            <div>
              <div className="font-semibold text-volt-green">₹{summary.cashbackEarned.toFixed(0)} Cashback Earned!</div>
              <div className="text-xs text-muted">Added to your EazeWallet</div>
            </div>
          </motion.div>
        )}

        {/* Review section */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5 }}
          className="glass rounded-2xl p-4 space-y-3"
        >
          {submitted ? (
            <div className="flex flex-col items-center gap-2 py-4 text-center">
              <CheckCircle2 className="w-8 h-8 text-charger-available" />
              <div className="font-semibold">Thanks for your review!</div>
              <div className="text-muted text-sm">Helps the EazeCharge community.</div>
            </div>
          ) : (
            <>
              <div className="font-semibold text-sm">Rate this charger</div>
              <StarRating rating={rating} onChange={setRating} />
              {rating > 0 && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  className="space-y-2"
                >
                  <textarea
                    className="input resize-none text-sm"
                    rows={2}
                    placeholder="How was your experience? (optional)"
                    value={review}
                    onChange={(e) => setReview(e.target.value)}
                  />
                  <input
                    className="input text-sm"
                    placeholder="💡 Quick tip for other EV drivers (optional)"
                    value={tip}
                    onChange={(e) => setTip(e.target.value)}
                  />
                  <button
                    onClick={() => reviewMutation.mutate()}
                    disabled={reviewMutation.isPending}
                    className="btn-primary w-full"
                  >
                    {reviewMutation.isPending ? 'Submitting...' : 'Submit Review'}
                  </button>
                </motion.div>
              )}
            </>
          )}
        </motion.div>
      </div>

      {/* Footer CTA */}
      <div className="px-4 pb-safe py-4 space-y-2">
        <button
          onClick={() => router.push('/map')}
          className="btn-primary w-full"
        >
          Back to Map
        </button>
        <button
          onClick={() => router.push('/profile')}
          className="btn-ghost w-full text-sm"
        >
          View Trip History
        </button>
      </div>
    </div>
  )
}
