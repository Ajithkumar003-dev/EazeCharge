import { useState, useRef } from 'react'
import {
  StyleSheet, View, Text, TextInput, TouchableOpacity,
  KeyboardAvoidingView, Platform, ActivityIndicator,
} from 'react-native'
import { useRouter } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import * as Haptics from 'expo-haptics'
import { MotiView } from 'moti'
import { useMutation } from '@tanstack/react-query'
import { api } from '../lib/api'
import { useAuthStore } from '../store/userStore'
import { COLORS } from '@eazecharge/shared'
import type { AuthResponse } from '@eazecharge/shared'

const COUNTRY_CODE = '+91'
const OTP_LENGTH = 6

export default function LoginScreen() {
  const router = useRouter()
  const { setUser, setTokens } = useAuthStore()
  const [step, setStep] = useState<'phone' | 'otp'>('phone')
  const [phone, setPhone] = useState('')
  const [otp, setOtp] = useState('')
  const [consent, setConsent] = useState(false)
  const [error, setError] = useState('')
  const otpRef = useRef<TextInput>(null)

  const sendOtpMutation = useMutation({
    mutationFn: (p: string) => api.post('/auth/otp/send', { phone: `${COUNTRY_CODE}${p}` }),
    onSuccess: () => { setError(''); setStep('otp') },
    onError: (e: any) => setError(e?.response?.data?.message ?? 'Failed to send OTP'),
  })

  const verifyOtpMutation = useMutation({
    mutationFn: (code: string) =>
      api.post<AuthResponse>('/auth/otp/verify', { phone: `${COUNTRY_CODE}${phone}`, otp: code }),
    onSuccess: (data) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      setUser(data.user)
      setTokens(data.tokens)
      if (data.isNewUser) {
        router.replace('/(auth)/onboarding')
      } else {
        router.replace('/(tabs)/map')
      }
    },
    onError: (e: any) => {
      setError(e?.response?.data?.message ?? 'Invalid OTP')
      setOtp('')
    },
  })

  const isValid = step === 'phone'
    ? phone.replace(/\D/g, '').length === 10 && consent
    : otp.length === OTP_LENGTH

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      {/* Logo */}
      <View style={styles.logo}>
        <View style={styles.logoIcon}>
          <Ionicons name="flash" size={32} color="#0A0A0F" />
        </View>
        <Text style={styles.logoText}>EazeCharge</Text>
        <Text style={styles.logoSub}>India's EV Charging Network</Text>
      </View>

      {/* Card */}
      <MotiView
        from={{ opacity: 0, translateY: 24 }}
        animate={{ opacity: 1, translateY: 0 }}
        style={styles.card}
      >
        {step === 'phone' ? (
          <>
            <Text style={styles.cardTitle}>Sign in with Phone</Text>
            <Text style={styles.cardSub}>We'll send you a 6-digit OTP</Text>

            <View style={styles.phoneRow}>
              <View style={styles.countryCode}>
                <Text style={styles.countryCodeText}>🇮🇳 +91</Text>
              </View>
              <TextInput
                style={styles.phoneInput}
                placeholder="98765 43210"
                placeholderTextColor="#555"
                keyboardType="phone-pad"
                maxLength={10}
                value={phone}
                onChangeText={(t) => setPhone(t.replace(/\D/g, ''))}
                autoFocus
              />
            </View>

            {/* DPDP Consent */}
            <TouchableOpacity
              style={styles.consentRow}
              onPress={() => { Haptics.selectionAsync(); setConsent(!consent) }}
              activeOpacity={0.7}
            >
              <View style={[styles.checkbox, consent && styles.checkboxChecked]}>
                {consent && <Ionicons name="checkmark" size={12} color="#0A0A0F" />}
              </View>
              <Text style={styles.consentText}>
                I agree to the{' '}
                <Text style={styles.consentLink}>Terms of Service</Text>
                {' '}and{' '}
                <Text style={styles.consentLink}>Privacy Policy</Text>
                {' '}(DPDP Act 2023)
              </Text>
            </TouchableOpacity>

            {error ? <Text style={styles.error}>{error}</Text> : null}

            <TouchableOpacity
              style={[styles.btn, !isValid && styles.btnDisabled]}
              onPress={() => sendOtpMutation.mutate(phone)}
              disabled={!isValid || sendOtpMutation.isPending}
            >
              {sendOtpMutation.isPending
                ? <ActivityIndicator color="#0A0A0F" />
                : <Text style={styles.btnText}>Send OTP →</Text>
              }
            </TouchableOpacity>
          </>
        ) : (
          <>
            <TouchableOpacity onPress={() => setStep('phone')} style={styles.backRow}>
              <Ionicons name="arrow-back" size={18} color="#888" />
              <Text style={styles.backText}>{COUNTRY_CODE} {phone}</Text>
            </TouchableOpacity>

            <Text style={styles.cardTitle}>Enter OTP</Text>
            <Text style={styles.cardSub}>Sent to your phone</Text>

            {/* OTP boxes */}
            <View style={styles.otpRow}>
              {Array.from({ length: OTP_LENGTH }).map((_, i) => (
                <View
                  key={i}
                  style={[
                    styles.otpBox,
                    otp.length === i && styles.otpBoxActive,
                    otp[i] && styles.otpBoxFilled,
                  ]}
                >
                  <Text style={styles.otpDigit}>{otp[i] ?? ''}</Text>
                </View>
              ))}
              <TextInput
                ref={otpRef}
                style={styles.otpHidden}
                keyboardType="number-pad"
                maxLength={OTP_LENGTH}
                value={otp}
                onChangeText={(t) => { setOtp(t.replace(/\D/g, '')); setError('') }}
                autoFocus
              />
            </View>

            {error ? <Text style={styles.error}>{error}</Text> : null}

            <TouchableOpacity
              style={[styles.btn, !isValid && styles.btnDisabled]}
              onPress={() => verifyOtpMutation.mutate(otp)}
              disabled={!isValid || verifyOtpMutation.isPending}
            >
              {verifyOtpMutation.isPending
                ? <ActivityIndicator color="#0A0A0F" />
                : <Text style={styles.btnText}>Verify & Sign In</Text>
              }
            </TouchableOpacity>

            <TouchableOpacity onPress={() => sendOtpMutation.mutate(phone)} style={styles.resendRow}>
              <Text style={styles.resendText}>Resend OTP</Text>
            </TouchableOpacity>
          </>
        )}
      </MotiView>
    </KeyboardAvoidingView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0A0A0F', justifyContent: 'center', paddingHorizontal: 24 },

  logo: { alignItems: 'center', marginBottom: 36 },
  logoIcon: {
    width: 72, height: 72, borderRadius: 24,
    backgroundColor: COLORS.electricBlue, alignItems: 'center', justifyContent: 'center',
    marginBottom: 12,
    shadowColor: COLORS.electricBlue, shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.6, shadowRadius: 20, elevation: 10,
  },
  logoText: { color: '#fff', fontSize: 26, fontFamily: 'PlusJakartaSans_800ExtraBold' },
  logoSub: { color: '#888', fontSize: 13, marginTop: 4 },

  card: {
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: 24, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)',
    padding: 24, gap: 14,
  },
  cardTitle: { color: '#fff', fontSize: 20, fontFamily: 'PlusJakartaSans_700Bold' },
  cardSub: { color: '#888', fontSize: 13, marginTop: -8 },

  phoneRow: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  countryCode: {
    backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 12,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 12, height: 48, justifyContent: 'center',
  },
  countryCodeText: { color: '#ccc', fontSize: 14 },
  phoneInput: {
    flex: 1, height: 48,
    backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 12,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 14, color: '#fff', fontSize: 17,
    fontFamily: 'PlusJakartaSans_600SemiBold', letterSpacing: 2,
  },

  consentRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  checkbox: {
    width: 20, height: 20, borderRadius: 6,
    borderWidth: 1.5, borderColor: '#555',
    alignItems: 'center', justifyContent: 'center',
    flexShrink: 0, marginTop: 1,
  },
  checkboxChecked: { backgroundColor: COLORS.electricBlue, borderColor: COLORS.electricBlue },
  consentText: { flex: 1, color: '#888', fontSize: 12, lineHeight: 18 },
  consentLink: { color: COLORS.electricBlue },

  error: { color: '#FF4444', fontSize: 12, textAlign: 'center' },

  btn: {
    backgroundColor: COLORS.electricBlue, borderRadius: 14, height: 50,
    alignItems: 'center', justifyContent: 'center',
  },
  btnDisabled: { backgroundColor: 'rgba(255,255,255,0.12)' },
  btnText: { color: '#0A0A0F', fontSize: 15, fontFamily: 'PlusJakartaSans_700Bold' },

  backRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  backText: { color: '#888', fontSize: 13 },

  otpRow: { flexDirection: 'row', gap: 8, position: 'relative', justifyContent: 'center' },
  otpBox: {
    width: 44, height: 54, borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center', justifyContent: 'center',
  },
  otpBoxActive: { borderColor: COLORS.electricBlue, backgroundColor: 'rgba(0,212,255,0.08)' },
  otpBoxFilled: { borderColor: 'rgba(0,212,255,0.4)', backgroundColor: 'rgba(0,212,255,0.08)' },
  otpDigit: { color: '#fff', fontSize: 22, fontFamily: 'PlusJakartaSans_700Bold' },
  otpHidden: { position: 'absolute', opacity: 0, width: '100%', height: '100%' },

  resendRow: { alignItems: 'center' },
  resendText: { color: COLORS.electricBlue, fontSize: 13 },
})
