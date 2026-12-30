import { View } from 'react-native'
import { reviewRevisionAction } from '@/features/academic/academic-actions'
import { REVISION_GRADES, REVISION_GRADE_LABELS } from '@/features/academic/academic-domain'
import { Button } from './controls'
import type { useSection } from './use-section'

/** How well a revision card was remembered. The answer decides when it comes back. */
export function ReviewButtons({ itemId, title, busy, run }: { itemId: string; title: string; busy: boolean; run: ReturnType<typeof useSection>['run'] }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {REVISION_GRADES.map((grade) => (
        <Button key={grade} plain label={REVISION_GRADE_LABELS[grade]} hint={title} disabled={busy} onPress={() => void run(reviewRevisionAction, { itemId, grade })} />
      ))}
    </View>
  )
}
