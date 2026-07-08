import { create } from 'zustand'
import type { ChatMessage } from '@eazecharge/shared'

interface TripStore {
  messages: ChatMessage[]
  conversationId: string | null
  isStreaming: boolean

  addMessage: (msg: ChatMessage) => void
  updateLastMessage: (patch: Partial<ChatMessage>) => void
  setConversationId: (id: string) => void
  setStreaming: (v: boolean) => void
  clearConversation: () => void
}

export const useTripStore = create<TripStore>((set) => ({
  messages: [],
  conversationId: null,
  isStreaming: false,

  addMessage: (msg) =>
    set((state) => ({ messages: [...state.messages, msg] })),

  updateLastMessage: (patch) =>
    set((state) => {
      const msgs = [...state.messages]
      const last = msgs[msgs.length - 1]
      if (!last) return {}
      // Merge content (append deltas) or replace metadata
      msgs[msgs.length - 1] = {
        ...last,
        ...(patch.content !== undefined
          ? { content: last.content + patch.content }
          : {}),
        ...(patch.metadata !== undefined
          ? { metadata: { ...last.metadata, ...patch.metadata } }
          : {}),
      }
      return { messages: msgs }
    }),

  setConversationId: (id) => set({ conversationId: id }),

  setStreaming: (isStreaming) => set({ isStreaming }),

  clearConversation: () =>
    set({ messages: [], conversationId: null, isStreaming: false }),
}))
