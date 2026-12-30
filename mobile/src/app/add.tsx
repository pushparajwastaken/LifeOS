import { useLocalSearchParams, useRouter } from 'expo-router'
import { useState } from 'react'
import { quickAddAction } from '@/features/quick-add/quick-add-actions'
import type { AddKind } from '@/features/search/search-domain'
import { clock } from '../data/clock'
import { ADD_KINDS, addFields, addInput, readStart } from '../data/incoming'
import type { ActionFields } from '../platform/run-action'
import { Button, Choices } from '../ui/controls'
import { appPath } from '../data/insights'
import { Form } from '../ui/form'
import { Page } from '../ui/page'
import { useSection, type Message } from '../ui/use-section'
import { refreshOutside } from '../widgets/refresh'

/** Quick add answers with a result instead of opening a page, so this screen runs it itself. */
const unused = async () => undefined

export default function Add() {
  const params = useLocalSearchParams()
  // A new share or shortcut starts the form again.
  return <AddForm key={JSON.stringify(params)} params={params} />
}

function AddForm({ params }: { params: Record<string, string | string[] | undefined> }) {
  const router = useRouter()
  const section = useSection(clock)
  const [start] = useState(() => readStart(params))
  const [kind, setKind] = useState<AddKind>(start.kind)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<Message | null>(null)
  const [added, setAdded] = useState<string | null>(null)
  const [count, setCount] = useState(0)
  const now = section.data

  async function save(_action: unknown, fields: ActionFields): Promise<string | null> {
    if (busy || !now) return null
    setBusy(true)
    setNotice(null)
    setAdded(null)
    try {
      const { input, due } = addInput(kind, fields, now.today)
      const result = await quickAddAction(input)
      if (!result.ok) {
        setNotice({ text: result.message, tone: 'error' })
        return null
      }
      setNotice({ text: result.existed ? 'That link is already in your library.' : `Added “${result.title}”${due ? `, due ${due}` : ''}.`, tone: 'info' })
      setAdded(appPath(result.href))
      setCount((value) => value + 1)
      void refreshOutside()
      void section.sync()
      return result.href
    } catch (error) {
      console.error('Quick add failed.', error)
      setNotice({ text: 'That could not be saved on this phone. Nothing was added.', tone: 'error' })
      return null
    } finally {
      setBusy(false)
    }
  }

  return (
    <Page title="Quick add" section={{ ...section, notice: notice ?? section.notice }}>
      {added ? <Button plain label="Open it" onPress={() => router.push(added as '/more')} /> : null}
      <Choices label="What to add" options={ADD_KINDS} value={[kind]} onChange={([chosen]) => setKind(chosen as AddKind)} />
      {/* What was shared fills the first form only, so it can't be added twice by mistake. */}
      {now ? <Form key={`${kind}-${count}`} fields={addFields(kind, now, count ? { kind, title: '', url: '', body: '' } : start)} action={unused} submit="Add" run={save} busy={busy} /> : null}
    </Page>
  )
}
