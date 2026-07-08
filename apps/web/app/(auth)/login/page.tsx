'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { motion, AnimatePresence } from 'framer-motion'
import { Phone, ArrowRight, RefreshCw, Shield } from 'lucide-react'
import { useAuthStore } from '@/store/userStore'
import { api } from '@/lib/api'

type Step = 'phone' | 'otp' | 'consent'

export default function LoginPage() {
  const router = useRouter()
  const { setTokens, setUser } = useAuthStore()

  const [step, setStep] = useState<Step>('phone')
  const [phone, setPhone] = useState('+91')
  const [otp, setOtp] = useState('')
  const [requestId, setRequestId] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [dpdpConsent, setDpdpConsent] = useState(false)

  async function sendOTP() {
    setError('')
    const phoneNum = phone.trim()
    if (!/^\+91[6-9]\d{9}$/.test(phoneNum)) {
      setError('Enter a valid 10-digit Indian mobile number')
      return
    }
    setLoading(true)
    try {
      const data = await api.post<{ requestId: string }>('/auth/otp/send', { phone: phoneNum })
      setRequestId(data.requestId)
      setStep('otp')
    } catch (err: unknown) {
      setError((err as Error).message || 'Failed to send OTP')
    } finally {
      setLoading(false)
    }
  }

  async function verifyOTP() {
    if (otp.length !== 6) { setError('Enter the 6-digit OTP'); return }
    setLoading(true)
    setError('')
    try {
      const data = await api.post<{
        accessToken: string; refreshToken: string; expiresIn: number
        user: { id: string; name: string; role: string; isNewUser: boolean }
      }>('/auth/otp/verify', { phone, otp, requestId, dpdpConsent })

      setTokens(data.accessToken, data.refreshToken)
      setUser(data.user)

      router.push(data.user.isNewUser ? '/onboarding' : '/map')
    } catch (err: unknown) {
      setError((err as Error).message || 'Invalid OTP')
    } finally {
      setLoading(false)
    }
  }

  function handleOTPInput(val: string) {
    const digits = val.replace(/\D/g, '').slice(0, 6)
    setOtp(digits)
    if (digits.length === 6) verifyOTP()
  }

  return (
    <div className="min-h-screen bg-background flex items-center justify-center px-4">
      {/* Background glow */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -left-40 w-96 h-96 rounded-full bg-primary/10 blur-3xl" />
        <div className="absolute -bottom-40 -right-40 w-96 h-96 rounded-full bg-volt-green/5 blur-3xl" />
      </div>

      <div className="w-full max-w-sm relative z-10">
        {/* Logo */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center mb-10"
        >
          <div className="inline-flex items-center gap-2 mb-3">
            <div className="w-10 h-10 rounded-xl bg-primary/20 border border-primary/30 flex items-center justify-center">
              <span className="text-xl">⚡</span>
            </div>
            <span className="text-2xl font-bold text-gradient-blue">EazeCharge</span>
          </div>
          <p className="text-muted text-sm">Charging made easy.</p>
        </motion.div>

        <AnimatePresence mode="wait">
          {step === 'phone' && (
            <motion.div
              key="phone"
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="glass-card space-y-5"
            >
              <div>
                <h1 className="text-xl font-bold mb-1">Welcome back</h1>
                <p className="text-muted text-sm">Enter your phone number to continue</p>
              </div>

              <div className="relative">
                <Phone className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
                <input
                  className="input pl-10"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  onKeyDown={(e) => e.key === 'Enter' && sendOTP()}
                  autoFocus
                />
              </div>

              {error && (
                <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-volt-red text-sm">
                  {error}
                </motion.p>
              )}

              <button className="btn-primary w-full flex items-center justify-center gap-2" onClick={sendOTP} disabled={loading}>
                {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <>Send OTP <ArrowRight className="w-4 h-4" /></>}
              </button>

              <p className="text-center text-muted text-xs">
                By continuing, you agree to our{' '}
                <a href="/privacy" className="text-primary hover:underline">Privacy Policy</a>
              </p>
            </motion.div>
          )}

          {step === 'otp' && (
            <motion.div
              key="otp"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 20 }}
              className="glass-card space-y-5"
            >
              <div>
                <h1 className="text-xl font-bold mb-1">Verify OTP</h1>
                <p className="text-muted text-sm">
                  Sent to <span className="text-white font-medium">{phone}</span>
                </p>
              </div>

              {/* OTP digit boxes */}
              <div className="flex gap-3 justify-center">
                {Array.from({ length: 6 }, (_, i) => (
                  <div
                    key={i}
                    className={`w-11 h-12 rounded-xl border-2 flex items-center justify-center text-lg font-bold transition-colors ${
                      otp[i]
                        ? 'border-primary bg-primary/10 text-white'
                        : 'border-white/10 bg-white/5 text-muted'
                    }`}
                  >
                    {otp[i] || '·'}
                  </div>
                ))}
              </div>

              {/* Hidden input for keyboard */}
              <input
                className="opacity-0 absolute -z-10 w-0 h-0"
                type="number"
                value={otp}
                onChange={(e) => handleOTPInput(e.target.value)}
                autoFocus
              />

              {/* DPDP Consent */}
              <label className="flex items-start gap-3 p-3 rounded-xl bg-white/5 cursor-pointer">
                <div className={`w-5 h-5 rounded border-2 flex-shrink-0 mt-0.5 transition-colors flex items-center justify-center
                  ${dpdpConsent ? 'bg-primary border-primary' : 'border-white/30'}`}
                  onClick={() => setDpdpConsent(!dpdpConsent)}
                >
                  {dpdpConsent && <span className="text-background text-xs font-bold">✓</span>}
                </div>
                <span className="text-xs text-muted leading-relaxed">
                  <Shield className="inline w-3 h-3 mr-1 text-primary" />
                  I consent to EazeCharge processing my personal data per{' '}
                  <a href="/dpdp" className="text-primary hover:underline">DPDP Act 2023</a> for providing charging services
                </span>
              </label>

              {error && (
                <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-volt-red text-sm text-center">
                  {error}
                </motion.p>
              )}

              <button className="btn-primary w-full flex items-center justify-center gap-2" onClick={verifyOTP} disabled={loading || otp.length < 6}>
                {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <>Verify & Continue <ArrowRight className="w-4 h-4" /></>}
              </button>

              <button
                className="w-full text-muted text-sm hover:text-white transition-colors"
                onClick={() => { setStep('phone'); setOtp(''); setError('') }}
              >
                ← Change number
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}
