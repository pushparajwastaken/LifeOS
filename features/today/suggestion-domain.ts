// When Today asks something instead of only listing. Pure TypeScript (node:test loads it).
import { z } from 'zod'
import type { Preferences } from '../settings/preferences-domain.ts'

/** Ids are kept in `profiles.preferences.dismissed`, so never reuse one for something else. */
export const suggestionSchema = z.enum(['daily-habit'])
export type Suggestion = z.infer<typeof suggestionSchema>

/** A new account in the simpler layout, before anything was added or skipped. */
export function isFirstVisit({ preferences, hasRecords }: { preferences: Preferences; hasRecords: boolean }): boolean {
  return preferences.layout === 'students' && !preferences.welcomed && !hasRecords
}

/** At most one suggestion. "No thanks" is final. */
export function nextSuggestion({ dismissed, doneTasks, habits }: { dismissed: readonly string[]; doneTasks: number; habits: number }): Suggestion | null {
  return doneTasks > 0 && habits === 0 && !dismissed.includes('daily-habit') ? 'daily-habit' : null
}
