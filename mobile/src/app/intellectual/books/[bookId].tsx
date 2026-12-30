import type { SupabaseClient } from '@supabase/supabase-js'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useCallback } from 'react'
import { View } from 'react-native'
import { deleteBookAction, deleteReadingAction, linkNoteToBookAction, logReadingAction, setBookStatusAction, unlinkNoteFromBookAction, updateBookAction } from '@/features/intellectual/intellectual-actions'
import { BOOK_STATUSES, BOOK_STATUS_LABELS } from '@/features/intellectual/intellectual-domain'
import { formatMinutes, plural } from '@/features/pillars/pillar-domain'
import { optionsFrom, readableDate } from '../../../data/form-fields'
import { bookFields, bookProgressText, loadBook, readingAmount, readingFields } from '../../../data/intellectual'
import { askToDelete } from '../../../ui/ask'
import { Body, Button, Choices, Heading, Notice, ProgressBar } from '../../../ui/controls'
import { Entry } from '../../../ui/entry'
import { Fold, Form } from '../../../ui/form'
import { Page } from '../../../ui/page'
import { useSection } from '../../../ui/use-section'

export default function BookPage() {
  const router = useRouter()
  const { bookId } = useLocalSearchParams<{ bookId: string }>()
  const load = useCallback((client: SupabaseClient, userId: string) => loadBook(client, userId, bookId), [bookId])
  const section = useSection(load)
  const { data, busy, run } = section
  if (!data?.detail) return <Page title="Book" section={section}>{data ? <Body>This book is no longer here.</Body> : null}</Page>

  const { detail: { book, progress, sessions, minutes, linkedNotes, linkableNotes, hasLoadError }, today } = data
  const facts = [book.author, book.started_on ? `started ${readableDate(book.started_on)}` : null, book.finished_on ? `finished ${readableDate(book.finished_on)}` : null].filter(Boolean).join(', ')
  return (
    <Page title="Book" section={section}>
      {hasLoadError ? <Notice tone="error" text="Part of this book could not be read." /> : null}
      <Heading>{book.title}</Heading>
      {facts ? <Body muted>{facts}</Body> : null}
      <Body>{bookProgressText(progress, book.total_pages)}. {plural(sessions.length, 'reading session')}, {formatMinutes(minutes)} logged.</Body>
      {progress.percent === null ? null : <ProgressBar label="Reading progress" percent={progress.percent} />}
      <Choices label="Status" options={optionsFrom(BOOK_STATUSES, BOOK_STATUS_LABELS)} value={[book.status]} onChange={([status]) => { if (!busy && status !== book.status) void run(setBookStatusAction, { bookId, status }) }} />

      <Heading>Reading log</Heading>
      <Fold plain={false} label="Log reading"><Form fields={readingFields(today)} hidden={{ bookId }} action={logReadingAction} submit="Log reading" run={run} busy={busy} /></Fold>
      <View>
        {sessions.map((session) => (
          <Entry key={session.id} title={session.session_date === today ? 'Today' : readableDate(session.session_date)} detail={[readingAmount(session), session.notes].filter(Boolean).join(', ')} busy={busy} onDelete={() => void run(deleteReadingAction, { sessionId: session.id })} />
        ))}
      </View>

      <Heading>Notes on this book</Heading>
      {linkedNotes.length === 0 ? <Body muted>No notes linked yet.</Body> : null}
      {linkedNotes.map((note) => (
        <View key={note.id}>
          <Entry title={note.title} onPress={() => router.push({ pathname: '/knowledge/[noteId]', params: { noteId: note.id } })} />
          <Button plain label="Unlink" hint={note.title} disabled={busy} onPress={() => void run(unlinkNoteFromBookAction, { bookId, noteId: note.id })} />
        </View>
      ))}
      {linkableNotes.length ? (
        <Fold label="Link a note">
          <Form fields={[{ name: 'noteId', label: 'Note', kind: 'choice', required: true, options: linkableNotes.map(({ id, title }) => ({ value: id, label: title })) }]} hidden={{ bookId }} action={linkNoteToBookAction} submit="Link note" run={run} busy={busy} />
        </Fold>
      ) : null}

      <Fold label="Edit book"><Form fields={bookFields(book)} hidden={{ bookId, status: book.status }} action={updateBookAction} submit="Save book" run={run} busy={busy} /></Fold>
      <Button plain label="Delete book" disabled={busy} onPress={() => askToDelete(`“${book.title}”`, () => void run(deleteBookAction, { bookId, confirm: 'delete' }).then((path) => { if (path === '/intellectual') router.back() }),
        'Its reading log is deleted too. Notes are kept. This cannot be undone.')} />
    </Page>
  )
}
