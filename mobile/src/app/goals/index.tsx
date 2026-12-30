import type { SupabaseClient } from '@supabase/supabase-js'
import { useRouter } from 'expo-router'
import { useCallback, useState } from 'react'
import { View } from 'react-native'
import { createGoalAction } from '@/features/goals/goal-actions'
import { GOAL_PILLAR_LABELS, GOAL_STATUSES, GOAL_STATUS_LABELS, type GoalPillar } from '@/features/goals/goal-domain'
import type { GoalsFilter } from '@/features/goals/goal-service'
import { goalFields, goalPeriodText, goalProgressText, loadGoals } from '../../data/goals'
import { Body, Choices, LinkRow, Notice } from '../../ui/controls'
import { Fold, Form } from '../../ui/form'
import { Page } from '../../ui/page'
import { useSection } from '../../ui/use-section'

export default function Goals() {
  const router = useRouter()
  const [filter, setFilter] = useState<GoalsFilter>('active')
  const load = useCallback((client: SupabaseClient, userId: string) => loadGoals(client, userId, filter), [filter])
  const section = useSection(load)
  const { data, busy, run } = section

  return (
    <Page title="Goals" section={section}>
      {data ? (
        <>
          {data.hasLoadError ? <Notice tone="error" text="Some goals could not be read." /> : null}
          <Fold plain={false} label="Set a goal">
            <Form fields={goalFields(data.today)} action={createGoalAction} submit="Create goal" run={run} busy={busy} onSaved={(path) => router.push(path as '/goals')} />
          </Fold>
          <Choices label="Show" value={[filter]} onChange={([next]) => setFilter(next as GoalsFilter)}
            options={[...GOAL_STATUSES.map((status) => ({ value: status, label: `${GOAL_STATUS_LABELS[status]} (${data.counts[status]})` })), { value: 'all', label: 'All' }]} />
          <View>
            {data.goals.map((goal) => (
              <LinkRow key={goal.id} title={goal.title} onPress={() => router.push({ pathname: '/goals/[goalId]', params: { goalId: goal.id } })}
                detail={[`${GOAL_PILLAR_LABELS[goal.pillar as GoalPillar] ?? goal.pillar}. ${goalPeriodText(goal, data.today)}`, goalProgressText(goal)].join('\n')} />
            ))}
          </View>
          {data.goals.length === 0 ? <Body muted>No goals here yet.</Body> : null}
          {data.truncated ? <Body muted>Showing the first {data.goals.length} goals.</Body> : null}
        </>
      ) : null}
    </Page>
  )
}
