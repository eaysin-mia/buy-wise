import type { ChatThread } from "@/modules/ai-agents/dtos/thread.dto"

const STORAGE_KEY_PREFIX = "app_chat_threads"

export function getStorageKey(userId?: string): string {
  return userId ? `${STORAGE_KEY_PREFIX}_${userId}` : STORAGE_KEY_PREFIX
}

export function loadThreads(userId?: string): ChatThread[] {
  if (typeof window === "undefined") return []
  try {
    const key = getStorageKey(userId)
    let raw = localStorage.getItem(key)

    // Graceful migration: if user is signed in but has no user-scoped threads yet,
    // migrate any existing guest threads so they are not lost.
    if (!raw && userId) {
      const guestRaw = localStorage.getItem(STORAGE_KEY_PREFIX)
      if (guestRaw) {
        localStorage.setItem(key, guestRaw)
        raw = guestRaw
      }
    }

    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch (err) {
    console.error("Failed to load chat threads:", err)
    return []
  }
}

export function saveThreads(threads: ChatThread[], userId?: string) {
  if (typeof window === "undefined") return
  try {
    localStorage.setItem(getStorageKey(userId), JSON.stringify(threads))
  } catch (err) {
    console.error("Failed to save chat threads:", err)
  }
}

export function generateThreadTitle(
  text: string,
  defaultTitle = "New conversation"
): string {
  const clean = text.replace(/[\r\n]+/g, " ").trim()
  if (!clean) return defaultTitle
  return clean.length > 40 ? `${clean.slice(0, 40).trim()}…` : clean
}

export function formatThreadDate(timestamp: number): string {
  const date = new Date(timestamp)
  const month = date.toLocaleDateString("en-US", { month: "short" })
  const day = date.getDate()
  return `${month} ${day}`
}
