// What the Communication screen shows. No React Native imports.
import type { SupabaseClient } from '@supabase/supabase-js'
import { COMMUNICATION_LIMITS, PRACTICE_TYPES, PRACTICE_TYPE_LABELS } from '@/features/communication/communication-domain'
import { getCommunicationData, type VideoRow } from '@/features/communication/communication-service'
import { clock } from './clock'
import { asText, optionsFrom, type FormField } from './form-fields'

export async function loadCommunication(client: SupabaseClient, userId: string) {
  const now = await clock(client, userId)
  return { ...(await getCommunicationData(client, userId, now.today, now.timeZone)), ...now }
}

export const speakingFields = (today: string, nowTime: string): FormField[] => [
  { name: 'type', label: 'Kind of practice', kind: 'choice', options: optionsFrom(PRACTICE_TYPES, PRACTICE_TYPE_LABELS), value: 'presentation' },
  { name: 'minutes', label: 'Minutes', kind: 'number', required: true, max: 4 },
  { name: 'date', label: 'Date', kind: 'date', required: true, value: today },
  { name: 'time', label: 'Time', kind: 'time', value: nowTime },
  { name: 'rating', label: 'How did it go? (1 to 5)', kind: 'choice', options: [{ value: '', label: 'Skip' }, ...['1', '2', '3', '4', '5'].map((value) => ({ value, label: value }))] },
  { name: 'recordingUrl', label: 'Recording link (optional)', kind: 'link', max: 2048, placeholder: 'https://' },
  { name: 'feedback', label: 'What would you change next time?', kind: 'long', max: COMMUNICATION_LIMITS.feedback },
]

const title: FormField = { name: 'title', label: 'Video idea', required: true, max: COMMUNICATION_LIMITS.title }
const topic: FormField = { name: 'topic', label: 'Topic (optional)', max: COMMUNICATION_LIMITS.topic }
export const newVideoFields: FormField[] = [title, topic]
export const videoFields = (video: VideoRow): FormField[] => [
  { ...title, label: 'Title', value: video.title }, { ...topic, value: asText(video.topic) },
  { name: 'videoUrl', label: 'Link', kind: 'link', max: 2048, value: asText(video.video_url) },
  { name: 'minutes', label: 'Length (minutes)', kind: 'number', max: 3, value: video.duration_seconds ? String(Math.round(video.duration_seconds / 60)) : '' },
]
