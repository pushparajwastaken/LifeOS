// What a form asks for, and the rules for its values. No React Native imports.
import { formatDateKey } from '@/features/habits/habit-domain'

export type Option = { value: string; label: string }
export type FormField = {
  name: string
  label: string
  kind?: 'text' | 'long' | 'number' | 'date' | 'time' | 'choice' | 'many' | 'link'
  value?: string | string[]
  options?: readonly Option[]
  max?: number
  placeholder?: string
  hint?: string
  required?: boolean
}

export const missingFields = (fields: readonly FormField[], values: Record<string, string | string[]>): string[] =>
  fields.filter(({ name, required }) => required && (typeof values[name] === 'string' ? !values[name].trim() : !values[name]?.length)).map(({ label }) => label)

export const optionsFrom = (values: readonly string[], labels: Record<string, string>): Option[] => values.map((value) => ({ value, label: labels[value] ?? value }))
/** More options than this are shown as a list to search instead of a row of buttons. */
export const LONG_LIST = 10
export function matchingOptions(options: readonly Option[], query: string): { found: Option[]; more: number } {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const all = options.filter(({ label }) => words.every((word) => label.toLowerCase().includes(word)))
  return { found: all.slice(0, 20), more: Math.max(0, all.length - 20) }
}
/** The id of the record an action would open next, such as /quests/<id>. */
export const savedId = (path: string, section: string): string | null => (path.startsWith(`${section}/`) ? path.slice(section.length + 1).split('/')[0] || null : null)
/** A saved value as text for a field. */
export const asText = (value: string | number | null | undefined): string => (value == null ? '' : String(value))

const two = (number: number) => String(number).padStart(2, '0')
/** The picker works in the phone's own time, so the parts are read the same way and no timezone can move the day. */
export const pickedDate = (date: Date): string => `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`
export const pickedTime = (date: Date): string => `${two(date.getHours())}:${two(date.getMinutes())}`
export function pickerStart(kind: 'date' | 'time', value: string, now: Date): Date {
  const parts = value.match(kind === 'date' ? /^(\d{4})-(\d{2})-(\d{2})$/ : /^(\d{2}):(\d{2})/)?.slice(1).map(Number)
  if (!parts) return now
  return kind === 'date' ? new Date(parts[0], parts[1] - 1, parts[2], 12) : new Date(now.getFullYear(), now.getMonth(), now.getDate(), parts[0], parts[1])
}
export const readableDate = (value: string): string => (/^\d{4}-\d{2}-\d{2}$/.test(value) ? formatDateKey(value, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) : value)
