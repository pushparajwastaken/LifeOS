import { deleteSessionAction, updateSessionAction } from '@/features/learning/learning-actions'
import type { SessionView } from '@/features/learning/learning-service'
import { sessionDetail, sessionFields, sessionTitle } from '../data/learning'
import { Entry } from './entry'
import { Form } from './form'
import type { useSection } from './use-section'

/** A learning session that opens into its edit form. A deleted one can be restored from the learning log for 30 days. */
export function SessionEntry({ session, context, busy, run }: {
  session: SessionView; context: Omit<Parameters<typeof sessionFields>[0], 'session' | 'fixed'>; busy: boolean; run: ReturnType<typeof useSection>['run']
}) {
  return (
    <Entry title={sessionTitle(session)} detail={sessionDetail(session, context.timeZone)} busy={busy} deleteDetail="You can restore it from the learning log for 30 days." onDelete={() => void run(deleteSessionAction, { sessionId: session.id })}>
      <Form fields={sessionFields({ ...context, session })} hidden={{ sessionId: session.id }} action={updateSessionAction} submit="Save session" run={run} busy={busy} />
    </Entry>
  )
}
