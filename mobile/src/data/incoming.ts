// Quick add, and what another app shares into LifeOS. No React Native imports, so node:test loads it.
import { NOTE_LIMITS } from '@/features/notes/note-domain'
import { formatDueDate, readTaskTitle, type QuickAddInput } from '@/features/quick-add/quick-add-domain'
import { RESOURCE_LIMITS } from '@/features/resources/resource-domain'
import type { AddKind } from '@/features/search/search-domain'
import { TASK_LIMITS } from '@/features/tasks/task-domain'
import type { FormField } from './form-fields'
import { sessionFields } from './learning'

export const ADD_KINDS: ReadonlyArray<{ value: AddKind; label: string }> = [{ value: 'task', label: 'Task' }, { value: 'note', label: 'Note' }, { value: 'session', label: 'Session' }, { value: 'link', label: 'Link' }]
export type Start = { kind: AddKind; title: string; url: string; body: string }

/** What a link, shortcut or widget asked for. It can come from any app, so an unknown kind means a task. */
export function readStart(params: Record<string, string | string[] | undefined>): Start {
  const text = (name: string, max: number) => (typeof params[name] === 'string' ? params[name].slice(0, max) : '')
  return {
    kind: ADD_KINDS.find(({ value }) => value === params.kind)?.value ?? 'task',
    title: text('title', NOTE_LIMITS.title), url: text('url', RESOURCE_LIMITS.url), body: text('body', NOTE_LIMITS.body),
  }
}

/** Shared text with a link in it becomes a saved link, anything else a note. Nothing is saved until the person agrees. */
export function sharedItem(shared: string): Start | null {
  const text = shared.trim()
  if (!text) return null
  const url = /https?:\/\/\S+/i.exec(text)?.[0].replace(/[)\]>.,;!?'"]+$/, '')
  const line = (value: string) => value.replace(/\s+/g, ' ').trim()
  if (url && url.length <= RESOURCE_LIMITS.url) {
    // Without the link, the text around it is often left with empty brackets or a loose dash.
    const title = line(text.replace(url, ' ').replace(/[([<]\s*[)\]>]/g, ' ')).replace(/[\s.,:;|–—-]+$/, '')
    return { kind: 'link', url, title: title.slice(0, RESOURCE_LIMITS.title), body: '' }
  }
  const [first] = text.split('\n')
  return { kind: 'note', url: '', title: line(first).slice(0, Math.min(80, NOTE_LIMITS.title)), body: text.slice(0, NOTE_LIMITS.body) }
}

export function addFields(kind: AddKind, now: { timeZone: string; today: string; nowTime: string }, start: Start): FormField[] {
  if (kind === 'task') return [
    { name: 'title', label: 'Task', required: true, max: TASK_LIMITS.title, value: start.title, hint: 'End with a day, such as “tomorrow” or “friday”, to set the due date.' },
    { name: 'dueDate', label: 'Due date', kind: 'date' },
  ]
  if (kind === 'note') return [{ name: 'title', label: 'Title', required: true, max: NOTE_LIMITS.title, value: start.title }, { name: 'body', label: 'Note', kind: 'long', max: NOTE_LIMITS.body, value: start.body }]
  if (kind === 'link') return [
    { name: 'url', label: 'Link', kind: 'link', required: true, max: RESOURCE_LIMITS.url, placeholder: 'https://', value: start.url },
    { name: 'title', label: 'Title', max: RESOURCE_LIMITS.title, placeholder: 'Taken from the link if empty', value: start.title },
  ]
  return sessionFields(now).filter(({ name }) => ['topic', 'sessionType', 'durationMinutes', 'date', 'time'].includes(name))
    .map((field) => (field.name === 'topic' ? { ...field, required: true, placeholder: undefined, value: start.title } : field))
}

/** The website's quick add input. A chosen date wins over a day written in the title, which then stays in the title. */
export function addInput(kind: AddKind, fields: Record<string, unknown>, today: string): { input: QuickAddInput; due: string | null } {
  if (kind !== 'task' || fields.dueDate) return { input: { kind, ...fields } as QuickAddInput, due: null }
  const { title, due } = readTaskTitle(String(fields.title), today)
  return { input: { kind, title, dueDate: due?.date ?? '' }, due: due ? formatDueDate(due.date, today) : null }
}
