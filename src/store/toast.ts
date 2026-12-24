import { create } from 'zustand'

export type ToastTone = 'info' | 'success' | 'error' | 'ai'

export interface ToastItem {
  id: number
  tone: ToastTone
  title: string
  body?: string
  action?: { label: string; onClick: () => void }
}

interface ToastState {
  items: ToastItem[]
  push: (item: Omit<ToastItem, 'id'>) => void
  dismiss: (id: number) => void
}

let nextId = 1
const MAX_VISIBLE = 3

export const useToasts = create<ToastState>()((set) => ({
  items: [],
  push: (item) => set((s) => ({ items: [...s.items, { ...item, id: nextId++ }].slice(-MAX_VISIBLE) })),
  dismiss: (id) => set((s) => ({ items: s.items.filter((t) => t.id !== id) })),
}))

const make = (tone: ToastTone) => (title: string, body?: string, action?: ToastItem['action']) =>
  useToasts.getState().push({ tone, title, body, action })

/** Call from anywhere: `toast.success('Report submitted')`. */
export const toast = { info: make('info'), success: make('success'), error: make('error'), ai: make('ai') }
