import { useRouter } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'
import { createBookAction, deleteReadingAction, logReadingAction } from '@/features/intellectual/intellectual-actions'
import { BOOK_STATUSES, BOOK_STATUS_LABELS } from '@/features/intellectual/intellectual-domain'
import { plural } from '@/features/pillars/pillar-domain'
import { optionsFrom, readableDate } from '../../data/form-fields'
import { bookFields, bookProgressText, loadIntellectual, readingAmount, readingFields } from '../../data/intellectual'
import { Body, Choices, Heading, LinkRow, Notice, ProgressBar } from '../../ui/controls'
import { Entry } from '../../ui/entry'
import { Fold, Form } from '../../ui/form'
import { Page } from '../../ui/page'
import { useSection } from '../../ui/use-section'
import { WeekBars } from '../../ui/week-bars'

export default function Intellectual() {
  const router = useRouter()
  const section = useSection(loadIntellectual)
  const { data, busy, run } = section
  const [status, setStatus] = useState('all')
  if (!data) return <Page title="Intellectual" section={section}>{null}</Page>

  const { books, thisWeek, weeks, recent, titles, today } = data
  const reading = books.filter((book) => book.status === 'reading')
  const listed = status === 'all' ? books : books.filter((book) => book.status === status)
  const open = (bookId: string) => router.push({ pathname: '/intellectual/books/[bookId]', params: { bookId } })
  return (
    <Page title="Intellectual" section={section}>
      {data.hasLoadError ? <Notice tone="error" text="Some reading records could not be read." /> : null}
      <Body>{plural(thisWeek.pages, 'page')} this week, {reading.length} reading now, {data.finishedThisYear} finished this year</Body>
      <Fold plain={false} label="Add book"><Form fields={bookFields()} action={createBookAction} submit="Add book" run={run} busy={busy} /></Fold>

      {reading.length ? <Heading>Reading now</Heading> : null}
      {reading.map((book) => (
        <View key={book.id} style={{ gap: 8 }}>
          <Entry title={book.title} onPress={() => open(book.id)} detail={[book.author, bookProgressText(book.progress, book.total_pages)].filter(Boolean).join(', ')} />
          {book.progress.percent === null ? null : <ProgressBar label={`${book.title} progress`} percent={book.progress.percent} />}
          <Fold label={`Log reading in ${book.title}`}><Form fields={readingFields(today)} hidden={{ bookId: book.id, returnTo: 'list' }} action={logReadingAction} submit="Log reading" run={run} busy={busy} /></Fold>
        </View>
      ))}

      {data.pagesSeries.some(Boolean) ? (
        <View style={{ gap: 20 }}>
          <WeekBars title="Pages read" weeks={weeks} values={data.pagesSeries} format={(value) => plural(value, 'page')} />
          <WeekBars title="Days with reading" weeks={weeks} values={data.daysSeries} format={(value) => plural(value, 'day')} />
        </View>
      ) : null}

      <Heading>Your books</Heading>
      {books.length ? <Choices label="Show" options={[{ value: 'all', label: 'All' }, ...optionsFrom(BOOK_STATUSES, BOOK_STATUS_LABELS)]} value={[status]} onChange={([next]) => setStatus(next)} /> : null}
      {listed.length === 0 ? <Body muted>{books.length ? 'No books with this status.' : 'No books yet.'}</Body> : null}
      <View>
        {listed.map((book) => <Entry key={book.id} title={book.title} onPress={() => open(book.id)} detail={[BOOK_STATUS_LABELS[book.status], book.author, book.finished_on ? `finished ${readableDate(book.finished_on)}` : null].filter(Boolean).join(', ')} />)}
      </View>

      {recent.length ? <Heading>Reading in the last two weeks</Heading> : null}
      <View>
        {recent.map((session) => (
          <Entry key={session.id} title={titles.get(session.book_id) ?? 'Book'} busy={busy} onDelete={() => void run(deleteReadingAction, { sessionId: session.id, returnTo: 'list' })}
            detail={[readingAmount(session), session.session_date === today ? 'today' : readableDate(session.session_date), session.notes].filter(Boolean).join(', ')} />
        ))}
      </View>
      <LinkRow title="Knowledge vault" detail={plural(data.noteCount, 'note')} onPress={() => router.push('/knowledge')} />
    </Page>
  )
}
