import { useState, useRef, useCallback } from 'react'
import {
  StyleSheet, View, Text, TextInput, TouchableOpacity,
  ScrollView, KeyboardAvoidingView, Platform, ActivityIndicator,
  Animated,
} from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { MotiView } from 'moti'
import * as Haptics from 'expo-haptics'
import { COLORS } from '@eazecharge/shared'
import type { ChatMessage, TripSSEEvent } from '@eazecharge/shared'
import { getAccessToken } from '../lib/api'
import { useTripStore } from '../store/tripStore'

const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3001'

const SUGGESTED_PROMPTS = [
  'Chennai to Salem, Nexon EV Max, 65% charge',
  'Best EV chargers between Bangalore and Mysore',
  'Mumbai to Pune highway — plan my charging stops',
]

function TypingDots() {
  return (
    <View style={styles.typingBubble}>
      {[0, 150, 300].map((delay, i) => (
        <MotiView
          key={i}
          from={{ translateY: 0 }}
          animate={{ translateY: -4 }}
          transition={{
            type: 'timing', duration: 400, delay,
            loop: true, repeatReverse: true,
          }}
          style={styles.typingDot}
        />
      ))}
    </View>
  )
}

function MessageBubble({ msg, isLast, isStreaming }: { msg: ChatMessage; isLast: boolean; isStreaming: boolean }) {
  const isUser = msg.role === 'user'

  return (
    <View style={[styles.msgRow, isUser ? styles.msgRowRight : styles.msgRowLeft]}>
      {!isUser && (
        <View style={styles.aiAvatar}>
          <Ionicons name="flash" size={14} color="#0A0A0F" />
        </View>
      )}
      <View style={[
        styles.bubble,
        isUser ? styles.bubbleUser : styles.bubbleAI,
        isLast && isStreaming && !isUser && styles.bubbleStreaming,
      ]}>
        <Text style={[styles.bubbleText, isUser && styles.bubbleTextUser]}>
          {msg.content}
          {isLast && isStreaming && !isUser && (
            <Text style={styles.cursor}>|</Text>
          )}
        </Text>
      </View>
    </View>
  )
}

export default function AIPlannerScreen() {
  const { messages, conversationId, isStreaming, setStreaming, addMessage, updateLastMessage, setConversationId } = useTripStore()
  const [input, setInput] = useState('')
  const [toolMessage, setToolMessage] = useState<string | null>(null)
  const scrollRef = useRef<ScrollView>(null)
  const abortRef = useRef<(() => void) | null>(null)

  const sendMessage = useCallback(async (text?: string) => {
    const msg = (text ?? input).trim()
    if (!msg || isStreaming) return
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
    setInput('')

    addMessage({ role: 'user', content: msg, timestamp: new Date().toISOString() })
    setStreaming(true)
    setToolMessage(null)

    addMessage({ role: 'assistant', content: '', timestamp: new Date().toISOString() })

    const controller = new AbortController()
    abortRef.current = () => controller.abort()

    try {
      const response = await fetch(`${API_URL}/v1/trips/plan`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${getAccessToken()}`,
        },
        body: JSON.stringify({ message: msg, conversationId, stream: true }),
        signal: controller.signal,
      })

      const reader = response.body!.getReader()
      const decoder = new TextDecoder()

      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        const chunk = decoder.decode(value, { stream: true })
        for (const line of chunk.split('\n')) {
          if (!line.startsWith('data: ')) continue
          try {
            const event = JSON.parse(line.slice(6)) as TripSSEEvent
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
          } catch { /* skip */ }
        }
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        updateLastMessage({ content: '⚠️ Failed to reach AI. Please try again.' })
      }
    } finally {
      setStreaming(false)
      setToolMessage(null)
    }
  }, [input, isStreaming, conversationId, addMessage, setStreaming, updateLastMessage, setConversationId])

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 88 : 0}
    >
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.aiIconHeader}>
          <Ionicons name="flash" size={18} color="#0A0A0F" />
        </View>
        <View>
          <Text style={styles.headerTitle}>EazeCharge AI</Text>
          <View style={styles.headerStatus}>
            {isStreaming && <View style={styles.liveIndicator} />}
            <Text style={styles.headerSubtitle}>
              {isStreaming ? 'Thinking...' : 'Your EV trip planner'}
            </Text>
          </View>
        </View>
      </View>

      {/* Messages */}
      <ScrollView
        ref={scrollRef}
        style={styles.messages}
        contentContainerStyle={styles.messagesContent}
        onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
      >
        {messages.length === 0 && (
          <MotiView
            from={{ opacity: 0, translateY: 20 }}
            animate={{ opacity: 1, translateY: 0 }}
            style={styles.emptyState}
          >
            <Text style={styles.emptyEmoji}>⚡</Text>
            <Text style={styles.emptyTitle}>Plan your EV journey</Text>
            <Text style={styles.emptySubtitle}>
              Tell me your route & vehicle — I'll plan optimal charging stops with food & activities.
            </Text>
            <View style={styles.suggestedList}>
              {SUGGESTED_PROMPTS.map((p, i) => (
                <TouchableOpacity
                  key={i}
                  style={styles.suggestedBtn}
                  onPress={() => sendMessage(p)}
                  activeOpacity={0.7}
                >
                  <Text style={styles.suggestedEmoji}>💬</Text>
                  <Text style={styles.suggestedText}>{p}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </MotiView>
        )}

        {messages.map((msg, i) => (
          <MessageBubble
            key={i}
            msg={msg}
            isLast={i === messages.length - 1}
            isStreaming={isStreaming}
          />
        ))}

        {toolMessage && (
          <View style={styles.toolRow}>
            <ActivityIndicator size="small" color={COLORS.electricBlue} />
            <Text style={styles.toolText}>{toolMessage}</Text>
          </View>
        )}

        {isStreaming && messages[messages.length - 1]?.role === 'assistant' && !messages[messages.length - 1]?.content && !toolMessage && (
          <View style={styles.msgRowLeft}>
            <View style={styles.aiAvatar}>
              <Ionicons name="flash" size={14} color="#0A0A0F" />
            </View>
            <TypingDots />
          </View>
        )}
      </ScrollView>

      {/* Input bar */}
      <View style={styles.inputBar}>
        <View style={styles.inputWrapper}>
          <TextInput
            style={styles.input}
            placeholder="Plan a trip or ask about chargers..."
            placeholderTextColor="#555"
            value={input}
            onChangeText={setInput}
            multiline
            maxLength={500}
          />
        </View>
        <TouchableOpacity
          style={[styles.sendBtn, (!input.trim() || isStreaming) && styles.sendBtnDisabled]}
          onPress={() => sendMessage()}
          disabled={!input.trim() || isStreaming}
        >
          {isStreaming ? (
            <ActivityIndicator size="small" color="#0A0A0F" />
          ) : (
            <Ionicons name="send" size={18} color="#0A0A0F" />
          )}
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0A0A0F' },

  header: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: 16, paddingTop: Platform.OS === 'ios' ? 52 : 16, paddingBottom: 12,
    borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.08)',
    backgroundColor: 'rgba(10,10,15,0.95)',
  },
  aiIconHeader: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: COLORS.electricBlue, alignItems: 'center', justifyContent: 'center',
  },
  headerTitle: { color: '#fff', fontFamily: 'PlusJakartaSans_700Bold', fontSize: 15 },
  headerStatus: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  liveIndicator: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#39FF14' },
  headerSubtitle: { color: '#888', fontSize: 11 },

  messages: { flex: 1 },
  messagesContent: { padding: 16, gap: 12, paddingBottom: 20 },

  emptyState: { alignItems: 'center', paddingTop: 24 },
  emptyEmoji: { fontSize: 48, marginBottom: 12 },
  emptyTitle: { color: '#fff', fontSize: 18, fontFamily: 'PlusJakartaSans_700Bold', marginBottom: 8 },
  emptySubtitle: { color: '#888', fontSize: 13, textAlign: 'center', marginBottom: 24, maxWidth: 280 },
  suggestedList: { width: '100%', gap: 8 },
  suggestedBtn: {
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)',
    padding: 12, flexDirection: 'row', alignItems: 'center', gap: 8,
  },
  suggestedEmoji: { fontSize: 14 },
  suggestedText: { color: '#ccc', fontSize: 13, flex: 1 },

  msgRow: { flexDirection: 'row', gap: 8, alignItems: 'flex-end' },
  msgRowRight: { justifyContent: 'flex-end' },
  msgRowLeft: { justifyContent: 'flex-start' },
  aiAvatar: {
    width: 28, height: 28, borderRadius: 14,
    backgroundColor: COLORS.electricBlue, alignItems: 'center', justifyContent: 'center', flexShrink: 0,
  },
  bubble: { maxWidth: '80%', borderRadius: 18, padding: 12 },
  bubbleUser: { backgroundColor: COLORS.electricBlue, borderBottomRightRadius: 4 },
  bubbleAI: { backgroundColor: 'rgba(255,255,255,0.08)', borderBottomLeftRadius: 4 },
  bubbleStreaming: { borderColor: 'rgba(0,212,255,0.3)', borderWidth: 1 },
  bubbleText: { color: '#ddd', fontSize: 14, lineHeight: 20 },
  bubbleTextUser: { color: '#0A0A0F', fontFamily: 'PlusJakartaSans_600SemiBold' },
  cursor: { color: COLORS.electricBlue },

  typingBubble: {
    flexDirection: 'row', gap: 4,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 18, borderBottomLeftRadius: 4,
    paddingHorizontal: 14, paddingVertical: 14, alignItems: 'center',
  },
  typingDot: {
    width: 7, height: 7, borderRadius: 3.5, backgroundColor: COLORS.electricBlue,
  },

  toolRow: {
    flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 36,
  },
  toolText: { color: '#888', fontSize: 12 },

  inputBar: {
    flexDirection: 'row', gap: 10, alignItems: 'flex-end',
    paddingHorizontal: 16, paddingVertical: 12,
    paddingBottom: Platform.OS === 'ios' ? 28 : 12,
    borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.08)',
    backgroundColor: 'rgba(10,10,15,0.95)',
  },
  inputWrapper: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 16, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 14, paddingVertical: 10,
    minHeight: 44, maxHeight: 120,
  },
  input: { color: '#fff', fontSize: 14, fontFamily: 'PlusJakartaSans_400Regular' },
  sendBtn: {
    width: 44, height: 44, borderRadius: 14,
    backgroundColor: COLORS.electricBlue,
    alignItems: 'center', justifyContent: 'center',
  },
  sendBtnDisabled: { backgroundColor: 'rgba(255,255,255,0.1)' },
})
