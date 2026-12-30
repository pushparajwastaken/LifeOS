import type { SupabaseClient } from '@supabase/supabase-js'
import { useRouter } from 'expo-router'
import { useCallback, useState } from 'react'
import { View } from 'react-native'
import { createNoteAction } from '@/features/notes/note-actions'
import { NOTE_TYPE_LABELS, excerpt, type NoteFilter } from '@/features/notes/note-domain'
import { savedId } from '../../data/form-fields'
import { NOTE_FILTERS, loadNotes, noteFields } from '../../data/knowledge'
import { Body, Choices, Notice } from '../../ui/controls'
import { Entry } from '../../ui/entry'
import { Fold, Form } from '../../ui/form'
import { Page } from '../../ui/page'
import { SearchBox } from '../../ui/search-box'
import { useSection } from '../../ui/use-section'

export default function Knowledge() {
  const router = useRouter()
  const [filter, setFilter] = useState<NoteFilter>('all')
  const [query, setQuery] = useState('')
  const load = useCallback((client: SupabaseClient, userId: string) => loadNotes(client, userId, filter, query), [filter, query])
  const section = useSection(load)
  const { data, busy, run } = section
  if (!data) return <Page title="Knowledge vault" section={section}>{null}</Page>

  const open = (noteId: string) => router.push({ pathname: '/knowledge/[noteId]', params: { noteId } })
  return (
    <Page title="Knowledge vault" section={section}>
      {data.hasLoadError ? <Notice tone="error" text="Some notes could not be read." /> : null}
      <Fold plain={false} label="Write a note">
        <Form fields={noteFields()} action={createNoteAction} submit="Save note" run={run} busy={busy} onSaved={(path) => { const id = savedId(path, '/knowledge'); if (id) open(id) }} />
      </Fold>
      <SearchBox label="Search notes" query={query} onSearch={setQuery} />
      <Choices label="Show" options={NOTE_FILTERS} value={[filter]} onChange={([next]) => setFilter(next as NoteFilter)} />
      {data.notes.length === 0 ? <Body muted>{query ? 'No notes match that search.' : 'No notes here yet.'}</Body> : null}
      <View>
        {data.notes.map((note) => <Entry key={note.id} title={note.title} onPress={() => open(note.id)} detail={[NOTE_TYPE_LABELS[note.note_type], ...note.quests.map(({ title }) => title), excerpt(note.body, 120)].filter(Boolean).join('. ')} />)}
      </View>
      {data.truncated ? <Body muted>Showing your 200 most recent matching notes. Search to narrow the list.</Body> : null}
    </Page>
  )
}
