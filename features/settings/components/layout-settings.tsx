import styles from '@/components/layout/page.module.css'
import { SubmitButton } from '@/features/quests/components/submit-button'
import type { Layout } from '../preferences-domain'
import { setLayoutAction } from '../settings-actions'

export function LayoutSettings({ layout }: { layout: Layout }) {
  const simpler = layout === 'students'
  return (
    <section className={styles.panel} id="layout" aria-labelledby="layout-heading">
      <div className={styles.sectionHeader}><h2 id="layout-heading">Layout</h2></div>
      <p className={styles.mutedNote}>
        {simpler
          ? 'You are using the simpler layout: Today, Calendar, Subjects and You. The classic layout has a menu with every page.'
          : 'The simpler layout is made for students. It has four places, Today, Calendar, Subjects and You, and one button to add anything. Nothing is deleted, and you can switch back at any time.'}
      </p>
      <form action={setLayoutAction} className={styles.inlineForm}>
        <input type="hidden" name="layout" value={simpler ? 'classic' : 'students'} />
        <SubmitButton variant="outline" pendingLabel="Switching…">{simpler ? 'Go back to the classic layout' : 'Use the simpler layout'}</SubmitButton>
      </form>
    </section>
  )
}
