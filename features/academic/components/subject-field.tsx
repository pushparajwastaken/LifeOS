import styles from '@/components/layout/page.module.css'
import { Field, FieldLabel } from '@/components/ui/field'
import type { SubjectOption } from '../subject-options'

/** Optional subject choice in a form, read by `chosenSubject`. Not shown to someone without subjects. */
export function SubjectField({ prefix, subjects, value }: { prefix: string; subjects: readonly SubjectOption[]; value?: string | null }) {
  if (subjects.length === 0) return null
  return (
    <Field>
      <FieldLabel htmlFor={`${prefix}-subject`}>Subject</FieldLabel>
      <select id={`${prefix}-subject`} name="subjectId" className={styles.nativeSelect} defaultValue={value ?? ''}>
        <option value="">No subject</option>
        {subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
      </select>
    </Field>
  )
}
