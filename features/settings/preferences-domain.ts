// What a person chose about the app itself, kept in `profiles.preferences`. Pure TypeScript (node:test loads it).
import { z } from 'zod'

export const layoutSchema = z.enum(['classic', 'students'])
export type Layout = z.infer<typeof layoutSchema>

/** What someone who never chose gets. */
export const DEFAULT_LAYOUT: Layout = 'students'

export type Preferences = {
  layout: Layout
  /** Suggestions answered with "No thanks". */
  dismissed: string[]
  welcomed: boolean
}

/** Reads stored preferences. Never throws: a value that can't be read becomes the default and the others are kept. */
export function readPreferences(value: unknown): Preferences {
  const stored = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>
  const layout = layoutSchema.safeParse(stored.layout)
  return {
    layout: layout.success ? layout.data : DEFAULT_LAYOUT,
    dismissed: Array.isArray(stored.dismissed) ? stored.dismissed.filter((item): item is string => typeof item === 'string') : [],
    welcomed: stored.welcomed === true,
  }
}
