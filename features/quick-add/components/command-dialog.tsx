'use client'

import { Dialog } from '@base-ui/react/dialog'
import { ArrowLeft, Search, X } from 'lucide-react'
import { useEffect, useEffectEvent, useId, useRef, useState, useSyncExternalStore } from 'react'
import { SearchPanel } from '@/features/search/components/search-panel'
import type { SearchOutcome } from '@/features/search/search-actions'
import type { AddKind } from '@/features/search/search-domain'
import type { QuickAddResult } from '../quick-add-actions'
import { isOpenShortcut, readQuickAdd, type QuickAddInput } from '../quick-add-domain'
import styles from './command-center.module.css'
import { EMPTY_DRAFTS, QuickAddForm, type Added, type Drafts, type FormProblem, type TimeZoneState } from './quick-add-form'

export type CommandActions = {
  search: (query: string) => Promise<SearchOutcome>
  add: (input: QuickAddInput) => Promise<QuickAddResult>
  readTimeZone: () => Promise<string | null>
}

const SEARCH_WAIT_MS = 12_000
const SAVE_WAIT_MS = 20_000

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('timeout')), ms)
  })
  return Promise.race([promise, limit]).finally(() => clearTimeout(timer))
}

/** The id of the copy whose dialog is open. The shell mounts one copy for wide screens and one for phones. */
let openCopy: string | null = null

const noSubscription = () => () => {}
const readIsMac = () => /mac|iphone|ipad/i.test(navigator.platform)

/** The dialog with its server calls passed in, so it can be tried without a database. The app uses CommandCenter. */
export function CommandDialog({ actions, className }: { actions: CommandActions; className?: string }) {
  const copyId = useId()
  const isMac = useSyncExternalStore(noSubscription, readIsMac, () => false)
  const [open, setOpen] = useState(false)
  const [view, setView] = useState<'search' | 'add'>('search')
  /** False until the view changes, because the dialog places the first focus itself and remembers where it came from. */
  const [switched, setSwitched] = useState(false)
  const [text, setText] = useState('')
  const [kind, setKind] = useState<AddKind>('task')
  const [drafts, setDrafts] = useState<Drafts>(EMPTY_DRAFTS)
  const [timeZone, setTimeZone] = useState<TimeZoneState>({ status: 'loading' })
  const [openedAt, setOpenedAt] = useState(() => new Date(0))
  const [saving, setSaving] = useState(false)
  const [problem, setProblem] = useState<FormProblem | null>(null)
  const [added, setAdded] = useState<Added | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  /** What had focus when the shortcut was used, to go back to on closing. Null when the button was used. */
  const returnTo = useRef<HTMLElement | null>(null)

  function changeOpen(next: boolean, from: HTMLElement | null = null) {
    // Closing mid-save would hide whether it worked. Saving always ends, by an answer or by the time limit.
    if (saving) return
    if (next) {
      returnTo.current = from
      setView('search')
      setSwitched(false)
      setText('')
      setProblem(null)
      setAdded(null)
    }
    openCopy = next ? copyId : null
    setOpen(next)
  }

  function showSearch() {
    if (saving) return
    setView('search')
    setSwitched(true)
    setProblem(null)
    setAdded(null)
  }

  const onShortcut = useEffectEvent((event: KeyboardEvent) => {
    if (!isOpenShortcut(event, isMac)) return
    // One key press, one dialog: the copy that is open answers, otherwise the first one to get the event.
    if (openCopy ? openCopy !== copyId : event.defaultPrevented) return
    event.preventDefault()
    const focused = document.activeElement
    if (!open) changeOpen(true, focused instanceof HTMLElement && focused !== document.body ? focused : null)
    else if (view === 'add') showSearch()
    else inputRef.current?.select()
  })
  useEffect(() => {
    const listener = (event: KeyboardEvent) => onShortcut(event)
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [])
  useEffect(() => () => {
    if (openCopy === copyId) openCopy = null
  }, [copyId])

  async function loadTimeZone() {
    setTimeZone({ status: 'loading' })
    const value = await withTimeout(actions.readTimeZone(), SEARCH_WAIT_MS).catch(() => null)
    setTimeZone(value ? { status: 'ready', timeZone: value } : { status: 'failed' })
  }

  function showAdd(next: AddKind) {
    const typed = text.trim()
    if (typed) {
      setDrafts((current) => ({
        ...current,
        ...(next === 'task' ? { task: { title: typed, keptPhrase: null } } : {}),
        ...(next === 'note' ? { note: { ...current.note, title: typed } } : {}),
        ...(next === 'session' ? { session: { ...current.session, topic: typed } } : {}),
        ...(next === 'link' ? { link: { ...current.link, url: typed } } : {}),
      }))
    }
    setKind(next)
    setOpenedAt(new Date())
    setView('add')
    setSwitched(true)
    if (timeZone.status !== 'ready') void loadTimeZone()
  }

  async function save(input: QuickAddInput, detail: string | null) {
    setAdded(null)
    const checked = readQuickAdd(input)
    if (!checked.ok) return setProblem(checked)
    setProblem(null)
    setSaving(true)
    // With an expired session the proxy redirects the call to the sign-in page, so it can fail or come back empty.
    let result: QuickAddResult | undefined
    try {
      result = await withTimeout(actions.add(input), SAVE_WAIT_MS)
    } catch {
      result = undefined
    }
    if (!result) {
      result = { ok: false, field: null, message: 'No answer from the server, so this may or may not have been saved. You may be offline or signed out. Check before you try again.' }
    }
    setSaving(false)
    if (!result.ok) return setProblem(result)
    setDrafts((current) => ({ ...current, [input.kind]: EMPTY_DRAFTS[input.kind] }))
    setOpenedAt(new Date())
    setText('')
    setAdded({ kind: input.kind, title: result.title, detail, href: result.href, existed: result.existed })
  }

  const keys = isMac ? '⌘ K' : 'Ctrl K'
  return (
    <Dialog.Root open={open} onOpenChange={(next) => changeOpen(next)}>
      <Dialog.Trigger className={`${styles.trigger}${className ? ` ${className}` : ''}`} aria-label="Search or add" aria-keyshortcuts={isMac ? 'Meta+K' : 'Control+K'}>
        <Search size={18} aria-hidden="true" />
        <span className={styles.triggerText}>Search or add</span>
        <kbd className={styles.keys}>{keys}</kbd>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop className={styles.backdrop} />
        <Dialog.Popup className={styles.popup} initialFocus={inputRef} finalFocus={() => (returnTo.current?.isConnected ? returnTo.current : true)}>
          <div className={styles.header}>
            {view === 'add' ? <button type="button" className={styles.iconButton} onClick={showSearch} aria-label="Back to search"><ArrowLeft size={18} aria-hidden="true" /></button> : null}
            <Dialog.Title className={styles.heading}>{view === 'add' ? 'Add' : 'Search or add'}</Dialog.Title>
            <Dialog.Close className={styles.iconButton} aria-label="Close"><X size={18} aria-hidden="true" /></Dialog.Close>
          </div>
          {view === 'search' ? (
            <SearchPanel
              text={text} onTextChange={setText} search={(query) => withTimeout(actions.search(query), SEARCH_WAIT_MS)}
              onAdd={showAdd} onClose={() => changeOpen(false)} inputRef={inputRef} takeFocus={switched}
            />
          ) : (
            <QuickAddForm
              kind={kind}
              onKindChange={(next) => { if (!saving) { setKind(next); setProblem(null); setAdded(null) } }}
              drafts={drafts}
              onDraftChange={(changed, change) => {
                if (saving) return
                setDrafts((current) => ({ ...current, [changed]: { ...current[changed], ...change } }))
              }}
              timeZone={timeZone} onRetryTimeZone={() => void loadTimeZone()} openedAt={openedAt}
              saving={saving} problem={problem} onProblem={setProblem} added={added}
              onSave={(input, detail) => void save(input, detail)} onLeave={() => changeOpen(false)}
            />
          )}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
