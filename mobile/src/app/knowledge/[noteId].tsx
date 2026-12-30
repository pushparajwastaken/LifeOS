import type { SupabaseClient } from '@supabase/supabase-js'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useCallback } from 'react'
import { View } from 'react-native'
import { deleteNoteAction, linkNoteToQuestAction, unlinkNoteFromQuestAction, updateNoteAction } from '@/features/notes/note-actions'
import { addNoteTagAction, linkNotesAction, removeNoteTagAction, unlinkNotesAction } from '@/features/notes/note-connection-actions'
import { NOTE_TYPE_LABELS } from '@/features/notes/note-domain'
import { moment } from '../../data/clock'
import { loadNote, noteFields, noteLinkFields, pickOne, tagFields } from '../../data/knowledge'
import { askToDelete } from '../../ui/ask'
import { Body, Button, Heading, LinkRow, Notice } from '../../ui/controls'
import { Entry, WebLink } from '../../ui/entry'
import { Fold, Form } from '../../ui/form'
import { Page } from '../../ui/page'
import { useSection } from '../../ui/use-section'

export default function NotePage() {
  const router = useRouter()
  const { noteId } = useLocalSearchParams<{ noteId: string }>()
  const load = useCallback((client: SupabaseClient, userId: string) => loadNote(client, userId, noteId), [noteId])
  const section = useSection(load)
  const { data, busy, run } = section
  if (!data?.detail) return <Page title="Note" section={section}>{data ? <Body>This note is no longer here.</Body> : null}</Page>

  const { detail: { note, linkedQuests, questOptions, hasLoadError }, connections: { tags, tagSuggestions, links, linkable, books, hasLoadError: linkError }, timeZone } = data
  const form = { run, busy }
  const here = { noteId, returnTo: `/knowledge/${noteId}` }
  return (
    <Page title="Note" section={section}>
      {hasLoadError || linkError ? <Notice tone="error" text="Some links could not be read." /> : null}
      <Heading>{note.title}</Heading>
      <Body muted>{NOTE_TYPE_LABELS[note.note_type]}, updated {moment(note.updated_at, timeZone, { month: 'short', day: 'numeric', year: 'numeric' })}</Body>
      <WebLink label="Open source" url={note.source_url} />
      {note.body ? <Body>{note.body}</Body> : <Body muted>This note has no text yet.</Body>}
      <Fold label="Edit note"><Form fields={noteFields(note)} hidden={{ noteId }} action={updateNoteAction} submit="Save note" {...form} /></Fold>

      <Heading>Tags</Heading>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {tags.map((tag) => <Button key={tag.id} plain label={`${tag.name}  ×`} hint="remove this tag" disabled={busy} onPress={() => void run(removeNoteTagAction, { noteId, tagId: tag.id })} />)}
      </View>
      <Fold label="Add a tag"><Form fields={tagFields(tagSuggestions)} hidden={{ noteId }} action={addNoteTagAction} submit="Add tag" {...form} /></Fold>

      <Heading>Linked notes</Heading>
      {links.map((link) => (
        <View key={link.id}>
          <Entry title={link.title} detail={link.label} onPress={() => router.push({ pathname: '/knowledge/[noteId]', params: { noteId: link.noteId } })} />
          <Button plain label="Unlink" hint={link.title} disabled={busy} onPress={() => void run(unlinkNotesAction, { noteId, linkId: link.id })} />
        </View>
      ))}
      {linkable.length ? <Fold label="Link another note"><Form fields={noteLinkFields(linkable)} hidden={{ noteId }} action={linkNotesAction} submit="Link notes" {...form} /></Fold> : <Body muted>There are no other notes to link.</Body>}

      <Heading>Linked quests</Heading>
      {linkedQuests.map((quest) => (
        <View key={quest.id}>
          <Entry title={quest.title} onPress={() => router.push({ pathname: '/quests/[questId]', params: { questId: quest.id } })} />
          <Button plain label="Unlink" hint={quest.title} disabled={busy} onPress={() => void run(unlinkNoteFromQuestAction, { ...here, questId: quest.id })} />
        </View>
      ))}
      {questOptions.length ? <Fold label="Link a quest"><Form fields={[pickOne('questId', 'Quest', questOptions)]} hidden={here} action={linkNoteToQuestAction} submit="Link quest" {...form} /></Fold> : null}

      {books.length ? <Heading>Books</Heading> : null}
      {books.map((book) => <LinkRow key={book.id} title={book.title} onPress={() => router.push({ pathname: '/intellectual/books/[bookId]', params: { bookId: book.id } })} />)}

      <Button plain label="Delete note" disabled={busy} onPress={() => askToDelete(`“${note.title}”`, () => void run(deleteNoteAction, { noteId, confirm: 'delete' }).then((path) => { if (path === '/knowledge') router.back() }))} />
    </Page>
  )
}
