'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { motion, AnimatePresence } from 'framer-motion'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Plus, ArrowDownLeft, ArrowUpRight, Zap, Gift } from 'lucide-react'
import { api } from '@/lib/api'
import type { WalletTransaction } from '@eazecharge/shared'

interface WalletData {
  balanceInr: number
  totalTopupInr: number
  totalSpentInr: number
  totalCashbackInr: number
  transactions: WalletTransaction[]
}

const TOPUP_AMOUNTS = [100, 250, 500, 1000, 2000]

function TransactionItem({ tx }: { tx: WalletTransaction }) {
  const isCredit = tx.type === 'topup' || tx.type === 'cashback' || tx.type === 'refund'
  const icon: Record<string, React.ReactNode> = {
    topup: <ArrowDownLeft className="w-4 h-4 text-charger-available" />,
    spend: <ArrowUpRight className="w-4 h-4 text-charger-occupied" />,
    cashback: <Gift className="w-4 h-4 text-volt-green" />,
    refund: <ArrowDownLeft className="w-4 h-4 text-primary" />,
  }

  return (
    <div className="flex items-center gap-3 py-3 border-b border-white/8 last:border-0">
      <div className={`w-9 h-9 rounded-full flex items-center justify-center ${
        isCredit ? 'bg-charger-available/10' : 'bg-charger-occupied/10'
      }`}>
        {icon[tx.type] ?? <Zap className="w-4 h-4 text-muted" />}
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-sm font-medium truncate">{tx.description}</div>
        <div className="text-muted text-xs">
          {new Date(tx.createdAt).toLocaleString('en-IN', {
            day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
          })}
        </div>
      </div>
      <div className={`font-bold text-sm ${isCredit ? 'text-charger-available' : 'text-charger-occupied'}`}>
        {isCredit ? '+' : '-'}₹{Math.abs(tx.amountInr).toFixed(0)}
      </div>
    </div>
  )
}

export default function WalletPage() {
  const router = useRouter()
  const queryClient = useQueryClient()
  const [topupAmount, setTopupAmount] = useState<number>(500)
  const [customAmount, setCustomAmount] = useState('')
  const [showTopup, setShowTopup] = useState(false)

  const { data, isLoading } = useQuery({
    queryKey: ['wallet'],
    queryFn: () => api.get<WalletData>('/payments/wallet'),
    staleTime: 30_000,
  })

  const topupMutation = useMutation({
    mutationFn: (amount: number) =>
      api.post('/payments/wallet/topup', { amountInr: amount }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['wallet'] })
      setShowTopup(false)
    },
  })

  const finalAmount = customAmount ? parseInt(customAmount) || 0 : topupAmount

  if (isLoading) {
    return (
      <div className="h-screen flex items-center justify-center bg-background">
        <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <div className="flex items-center gap-3 px-4 py-3 pt-safe glass border-b border-white/8">
        <button onClick={() => router.back()} className="text-muted hover:text-white p-1">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h1 className="font-semibold">EazeWallet</h1>
      </div>

      {/* Balance hero */}
      <div className="px-4 py-8 bg-gradient-to-b from-primary/10 to-transparent text-center">
        <motion.div
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', damping: 15 }}
        >
          <div className="text-muted text-sm mb-2">Available Balance</div>
          <div className="text-5xl font-black text-white mb-1">
            ₹{data?.balanceInr.toFixed(0) ?? '0'}
          </div>
          <div className="text-muted text-xs">EazeCharge Wallet</div>
        </motion.div>

        <button
          onClick={() => setShowTopup(true)}
          className="btn-primary mt-6 mx-auto flex items-center gap-2 px-6"
        >
          <Plus className="w-4 h-4" />
          Add Money
        </button>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-3 gap-3 px-4 mb-4">
        {[
          { label: 'Total Added', value: `₹${data?.totalTopupInr.toFixed(0) ?? 0}`, icon: '💰' },
          { label: 'Total Spent', value: `₹${data?.totalSpentInr.toFixed(0) ?? 0}`, icon: '⚡' },
          { label: 'Cashback', value: `₹${data?.totalCashbackInr.toFixed(0) ?? 0}`, icon: '🎁' },
        ].map((s) => (
          <div key={s.label} className="bg-white/5 rounded-2xl p-3 text-center border border-white/8">
            <div className="text-xl mb-1">{s.icon}</div>
            <div className="font-bold text-sm">{s.value}</div>
            <div className="text-muted text-[10px]">{s.label}</div>
          </div>
        ))}
      </div>

      {/* Cashback info banner */}
      <div className="mx-4 mb-4 bg-volt-green/10 border border-volt-green/20 rounded-2xl p-3 flex items-center gap-3">
        <span className="text-xl">🎁</span>
        <div className="text-xs text-muted">
          Earn <span className="text-volt-green font-semibold">1–5% cashback</span> on every charging session!
          Higher sessions = more cashback.
        </div>
      </div>

      {/* Transactions */}
      <div className="px-4">
        <h2 className="font-semibold text-sm mb-3">Transaction History</h2>
        {data?.transactions && data.transactions.length > 0 ? (
          <div className="glass rounded-2xl px-4 divide-y divide-white/8">
            {data.transactions.map((tx) => (
              <TransactionItem key={tx.id} tx={tx} />
            ))}
          </div>
        ) : (
          <div className="text-center py-10 text-muted text-sm">
            No transactions yet. Add money to get started!
          </div>
        )}
      </div>

      {/* Topup sheet */}
      <AnimatePresence>
        {showTopup && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/60 z-40"
              onClick={() => setShowTopup(false)}
            />
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 30, stiffness: 300 }}
              className="fixed bottom-0 left-0 right-0 z-50 glass rounded-t-3xl p-6 pb-10"
            >
              <div className="flex justify-center mb-5">
                <div className="w-10 h-1 rounded-full bg-white/20" />
              </div>

              <h3 className="font-bold text-lg mb-4">Add Money</h3>

              {/* Preset amounts */}
              <div className="grid grid-cols-5 gap-2 mb-4">
                {TOPUP_AMOUNTS.map((amt) => (
                  <button
                    key={amt}
                    onClick={() => { setTopupAmount(amt); setCustomAmount('') }}
                    className={`py-2.5 rounded-xl text-sm font-semibold transition-all ${
                      topupAmount === amt && !customAmount
                        ? 'bg-primary text-background'
                        : 'bg-white/10 text-muted hover:text-white'
                    }`}
                  >
                    {amt}
                  </button>
                ))}
              </div>

              {/* Custom amount */}
              <div className="mb-5">
                <input
                  className="input"
                  placeholder="Or enter custom amount (₹)"
                  value={customAmount}
                  onChange={(e) => setCustomAmount(e.target.value.replace(/\D/g, ''))}
                  inputMode="numeric"
                />
              </div>

              {/* Selected amount display */}
              <div className="text-center mb-5">
                <span className="text-muted text-sm">Adding </span>
                <span className="text-2xl font-black text-primary">₹{finalAmount || '—'}</span>
                <span className="text-muted text-sm"> to wallet</span>
              </div>

              <button
                onClick={() => finalAmount > 0 && topupMutation.mutate(finalAmount)}
                disabled={finalAmount < 10 || topupMutation.isPending}
                className="btn-primary w-full"
              >
                {topupMutation.isPending ? 'Processing...' : `Pay ₹${finalAmount} via Razorpay`}
              </button>

              <div className="flex items-center justify-center gap-2 mt-3 text-muted text-xs">
                <span>🔒</span>
                Secured by Razorpay · UPI / Card / Netbanking
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  )
}
