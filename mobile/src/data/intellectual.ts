// What the Intellectual screens show. No React Native imports.
import type { SupabaseClient } from '@supabase/supabase-js'
import { BOOK_LIMITS, BOOK_STATUSES, BOOK_STATUS_LABELS, type BookProgress } from '@/features/intellectual/intellectual-domain'
import { getBookDetail, getIntellectualData, type BookRow, type ReadingRow } from '@/features/intellectual/intellectual-service'
import { formatMinutes, plural } from '@/features/pillars/pillar-domain'
import { clock } from './clock'
import { asText, optionsFrom, type FormField } from './form-fields'

export async function loadIntellectual(client: SupabaseClient, userId: string) {
  const now = await clock(client, userId)
  return { ...(await getIntellectualData(client, userId, now.today)), ...now }
}
export const loadBook = async (client: SupabaseClient, userId: string, bookId: string) => ({ detail: await getBookDetail(client, userId, bookId), ...(await clock(client, userId)) })

/** A saved book's status is changed on its own, so its edit form leaves it out. */
export const bookFields = (book?: BookRow): FormField[] => [
  { name: 'title', label: 'Title', required: true, max: BOOK_LIMITS.title, value: asText(book?.title) },
  { name: 'author', label: 'Author', max: BOOK_LIMITS.author, value: asText(book?.author) },
  { name: 'totalPages', label: 'Pages (optional)', kind: 'number', max: 5, value: asText(book?.total_pages) },
  ...(book ? [] : [{ name: 'status', label: 'Status', kind: 'choice', options: optionsFrom(BOOK_STATUSES, BOOK_STATUS_LABELS), value: 'reading' } satisfies FormField]),
]
export const readingFields = (today: string): FormField[] => [
  { name: 'pages', label: 'Pages read', kind: 'number', max: 4 }, { name: 'minutes', label: 'Minutes', kind: 'number', max: 4, hint: 'Enter pages, minutes, or both.' },
  { name: 'date', label: 'Date', kind: 'date', required: true, value: today }, { name: 'notes', label: 'Note (optional)', max: BOOK_LIMITS.notes },
]

export const bookProgressText = (progress: BookProgress, totalPages: number | null) => progress.percent === null
  ? (progress.pagesRead ? `${plural(progress.pagesRead, 'page')} read` : 'no pages logged yet') : `${progress.pagesRead} of ${plural(totalPages ?? 0, 'page')}, ${progress.percent}%`
export const readingAmount = ({ pages_read: pages, duration_minutes: minutes }: ReadingRow) => [pages ? plural(pages, 'page') : null, minutes ? formatMinutes(minutes) : null].filter(Boolean).join(', ')
