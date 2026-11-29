/** "good morning" from 05:00, "good afternoon" from 12:00, "good evening" from 18:00 and through the night. */
export function greetingFor(now: Date, timeZone: string): string {
  let hour: number
  try {
    hour = Number(new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', hourCycle: 'h23' }).format(now))
  } catch {
    hour = now.getUTCHours()
  }
  if (hour >= 5 && hour < 12) return 'good morning'
  if (hour >= 12 && hour < 18) return 'good afternoon'
  return 'good evening'
}

/** The first word of the display name, or null for the "Your space" placeholder. */
export function firstName(name: string): string | null {
  const trimmed = name.trim()
  if (!trimmed || trimmed === 'Your space') return null
  return trimmed.split(/\s+/)[0]
}
