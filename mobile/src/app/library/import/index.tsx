import { File } from 'expo-file-system'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'
import { stageChromeImportAction } from '@/features/imports/import-actions'
import { moment } from '../../../data/clock'
import { savedId } from '../../../data/form-fields'
import { RUN_STATUS_LABELS, bookmarksFile, loadImports, runName } from '../../../data/imports'
import { Body, Button, Heading, LinkRow, Notice } from '../../../ui/controls'
import { Page } from '../../../ui/page'
import { useSection } from '../../../ui/use-section'

export default function Imports() {
  const router = useRouter()
  const section = useSection(loadImports)
  const { data, busy, run } = section
  const [problem, setProblem] = useState<string | null>(null)
  if (!data) return <Page title="Import bookmarks" section={section}>{null}</Page>

  const open = (runId: string) => router.push({ pathname: '/library/import/[runId]', params: { runId } })
  async function pick() {
    setProblem(null)
    try {
      const { result } = await File.pickFileAsync({ mimeTypes: ['text/html'] })
      if (!result) return
      const path = await run(stageChromeImportAction, { file: bookmarksFile({ name: result.name, size: result.size, text: () => result.text() }) })
      const id = path && savedId(path, '/library/import')
      if (id) open(id)
    } catch (error) {
      console.error('A bookmarks file could not be read.', error)
      setProblem('That file could not be read. Choose it again.')
    }
  }

  return (
    <Page title="Import bookmarks" section={section}>
      {data.hasLoadError ? <Notice tone="error" text="Earlier imports could not be read." /> : null}
      <Body>Export your bookmarks from a browser on a computer as an HTML file, then choose that file here. You review the list before anything is imported.</Body>
      {problem ? <Notice tone="error" text={problem} /> : null}
      <Button label={busy ? 'Reading file…' : 'Choose bookmarks file'} disabled={busy} onPress={() => void pick()} />
      <Heading>Previous imports</Heading>
      {data.runs.length === 0 ? <Body muted>No imports yet.</Body> : null}
      <View>
        {data.runs.map((item) => (
          <LinkRow key={item.id} title={runName(item)} onPress={() => open(item.id)}
            detail={`${RUN_STATUS_LABELS[item.status]}, ${moment(item.created_at, data.timeZone)}, ${item.status === 'completed' ? `${item.items_imported} imported, ${item.items_duplicate} already saved` : `${item.items_staged} links`}`} />
        ))}
      </View>
    </Page>
  )
}
