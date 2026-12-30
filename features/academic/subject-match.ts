// Finds a subject in what someone typed. Pure TypeScript (node:test loads it).

type Named = { id: string; name: string }

/** True when `name` is in `text` as whole words, in any case. */
export function containsName(text: string, name: string): boolean {
  const wanted = name.trim()
  if (!wanted) return false
  const escaped = wanted.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')
  return new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'iu').test(text)
}

/** The user's subject named in `text`. "Computer Science" wins over "Science". */
export function matchSubject(text: string, subjects: readonly Named[]): Named | null {
  return [...subjects].sort((a, b) => b.name.length - a.name.length).find((subject) => containsName(text, subject.name)) ?? null
}

/** Offered to someone who has no such subject yet. "Computer Science" comes before "Science", which it contains. */
const COMMON_SUBJECTS = [
  'Maths', 'English', 'Biology', 'Chemistry', 'Physics', 'Computer Science', 'Science', 'History', 'Geography', 'Economics', 'Psychology',
  'Art', 'Music', 'French', 'Spanish', 'German', 'Hindi',
]

/** The subject `topic` seems to be about: one of the user's own, else a common one, which has no id yet. */
export function guessSubject(topic: string, subjects: readonly Named[]): { id: string | null; name: string } | null {
  const own = matchSubject(topic, subjects)
  if (own) return { id: own.id, name: own.name }
  const common = COMMON_SUBJECTS.find((name) => containsName(topic, name))
  return common ? { id: null, name: common } : null
}
