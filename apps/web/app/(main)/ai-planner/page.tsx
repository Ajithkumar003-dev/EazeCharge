'use client'

import { useState, useRef, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { motion, AnimatePresence } from 'framer-motion'
import { ArrowLeft, Send, Mic, MicOff, Loader2, Zap, MapPin, UtensilsCrossed } from 'lucide-react'
import { useTripStore } from '@/store/tripStore'
import { ItineraryCard } from '@/components/ai/ItineraryCard'
import type { ChatMessage, TripSSEEvent } from '@eazecharge/shared'

const SUGGESTED_PROMPTS = [
  'Chennai to Salem, Nexon EV Max, 65% charge',
  'Best EV chargers between Bangalore and Mysore',
  'Mumbai to Pune highway — plan my charging stops',
  'I\'m at 20% battery near Delhi, find nearest charger',
]

function TypingIndicator() {
  return (
    <div className="flex gap-1 items-center px-4 py-3 glass rounded-2xl rounded-bl-sm w-fit">
      {[0, 0.15, 0.3].map((delay, i) => (
        <motion.div
          key={i}
          className="w-2 h-2 rounded-full bg-primary"
          animate={{ y: [0, -4, 0] }}
          transition={{ repeat: Infinity, duration: 0.8, delay }}
        />
      ))}
    </div>
  )
}

function ToolUseIndicator({ message }: { message: string }) {
  return (
    <motion.div
      initial={{ opacity: 0, x: -10 }}
      animate={{ opacity: 1, x: 0 }}
      className="flex items-center gap-2 text-xs text-muted"
    >
      <Loader2 className="w-3 h-3 animate-spin text-primary" />
      {message}
    </motion.div>
  )
}

export default function AIPlannerPage() {
  const router = useRouter()
  const { messages, conversationId, isStreaming, setStreaming, addMessage, updateLastMessage, setConversationId } = useTripStore()
  const [input, setInput] = useState('')
  const [toolMessage, setToolMessage] = useState<string | null>(null)
  const [isRecording, setIsRecording] = useState(false)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, toolMessage])

  const sendMessage = useCallback(async (text?: string) => {
    const msg = (text ?? input).trim()
    if (!msg || isStreaming) return
    setInput('')

    const userMsg: ChatMessage = {
      role: 'user',
      content: msg,
      timestamp: new Date().toISOString(),
    }
    addMessage(userMsg)
    setStreaming(true)
    setToolMessage(null)

    const aiMsg: ChatMessage = {
      role: 'assistant',
      content: '',
      timestamp: new Date().toISOString(),
    }
    addMessage(aiMsg)

    const controller = new AbortController()
    abortRef.current = controller

    try {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/v1/trips/plan`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${localStorage.getItem('access_token')}`,
          },
          body: JSON.stringify({
            message: msg,
            conversationId,
            stream: true,
          }),
          signal: controller.signal,
        }
      )

      const reader = response.body!.getReader()
      const decoder = new TextDecoder()

      while (true) {
        const { done, value } = await reader.read()
        if (done) break

        const chunk = decoder.decode(value, { stream: true })
        for (const line of chunk.split('\n')) {
          if (!line.startsWith('data: ')) continue
          const raw = line.slice(6)

          try {
            const event = JSON.parse(raw) as TripSSEEvent

            switch (event.type) {
              case 'text_delta':
                updateLastMessage({ content: event.content ?? '' })
                break
              case 'tool_use':
                setToolMessage(event.message ?? null)
                break
              case 'itinerary':
                updateLastMessage({ metadata: { itinerary: event.itinerary } })
                setToolMessage(null)
                break
              case 'done':
                setToolMessage(null)
                if (event.conversationId) setConversationId(event.conversationId as string)
                break
              case 'error':
                updateLastMessage({ content: `⚠️ ${event.error}` })
                break
            }
          } catch { /* skip malformed */ }
        }
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        updateLastMessage({ content: '⚠️ Failed to reach AI service. Please try again.' })
      }
    } finally {
      setStreaming(false)
      setToolMessage(null)
    }
  }, [input, isStreaming, conversationId, addMessage, setStreaming, updateLastMessage, setConversationId])

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      sendMessage()
    }
  }

  return (
    <div className="h-screen bg-background flex flex-col">
      {/* Header */}
      <div className="flex items-center gap-3 px-4 py-3 pt-safe glass border-b border-white/8">
        <button onClick={() => router.back()} className="text-muted hover:text-white p-1">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-full bg-primary/20 border border-primary/30 flex items-center justify-center">
            <Zap className="w-4 h-4 text-primary" />
          </div>
          <div>
            <div className="font-semibold text-sm">EazeCharge AI</div>
            <div className="text-muted text-xs">
              {isStreaming ? (
                <span className="flex items-center gap-1">
                  <div className="w-1.5 h-1.5 rounded-full bg-volt-green animate-pulse" />
                  Thinking...
                </span>
              ) : 'Your EV trip planner'}
            </div>
          </div>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {messages.length === 0 && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-center py-8"
          >
            <div className="text-5xl mb-4">⚡</div>
            <h2 className="text-xl font-bold mb-2">Plan your EV journey</h2>
            <p className="text-muted text-sm mb-6 max-w-sm mx-auto">
              Tell me your origin, destination, and vehicle — I'll plan optimal charging stops with food & activities.
            </p>

            {/* Suggested prompts */}
            <div className="grid gap-2 max-w-sm mx-auto">
              {SUGGESTED_PROMPTS.map((prompt, i) => (
                <motion.button
                  key={i}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.1 }}
                  onClick={() => sendMessage(prompt)}
                  className="glass border border-white/10 rounded-xl px-4 py-3 text-sm text-left hover:border-primary/30 hover:bg-primary/5 transition-all"
                >
                  <span className="text-muted mr-2">💬</span>
                  {prompt}
                </motion.button>
              ))}
            </div>
          </motion.div>
        )}

        {messages.map((msg, i) => (
          <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[85%] ${msg.role === 'user' ? 'order-2' : 'order-1'}`}>
              {msg.role === 'user' ? (
                <div className="bg-primary text-background rounded-2xl rounded-br-sm px-4 py-2.5 text-sm font-medium">
                  {msg.content}
                </div>
              ) : (
                <div className="space-y-3">
                  {msg.content && (
                    <div className="glass rounded-2xl rounded-bl-sm px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap">
                      {msg.content}
                      {isStreaming && i === messages.length - 1 && (
                        <span className="inline-block w-0.5 h-4 bg-primary animate-pulse ml-0.5 align-middle" />
                      )}
                    </div>
                  )}
                  {msg.metadata?.itinerary && (
                    <ItineraryCard itinerary={msg.metadata.itinerary} />
                  )}
                </div>
              )}
            </div>
          </div>
        ))}

        {/* Tool use indicator */}
        {toolMessage && (
          <div className="flex justify-start">
            <ToolUseIndicator message={toolMessage} />
          </div>
        )}

        {/* Typing indicator when streaming and no content yet */}
        {isStreaming && messages[messages.length - 1]?.role === 'assistant' && !messages[messages.length - 1]?.content && !toolMessage && (
          <div className="flex justify-start">
            <TypingIndicator />
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input bar */}
      <div className="px-4 py-3 pb-safe glass border-t border-white/8">
        <div className="flex gap-2 items-end max-w-2xl mx-auto">
          <div className="flex-1 relative">
            <textarea
              ref={inputRef}
              className="input resize-none min-h-[44px] max-h-32 py-3 pr-12"
              placeholder="Plan a trip or ask about chargers..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              rows={1}
              style={{ height: 'auto' }}
              onInput={(e) => {
                const t = e.target as HTMLTextAreaElement
                t.style.height = 'auto'
                t.style.height = t.scrollHeight + 'px'
              }}
            />
          </div>

          <motion.button
            whileTap={{ scale: 0.9 }}
            onClick={() => sendMessage()}
            disabled={!input.trim() || isStreaming}
            className={`w-11 h-11 rounded-xl flex items-center justify-center transition-all flex-shrink-0 ${
              input.trim() && !isStreaming
                ? 'bg-primary text-background shadow-glow-blue'
                : 'bg-white/10 text-muted cursor-not-allowed'
            }`}
          >
            {isStreaming ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
          </motion.button>
        </div>
      </div>
    </div>
  )
}
