'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type RefObject } from 'react'
import { NAV_GROUPS, SETTINGS_LINK } from '@/components/layout/nav-links'
import { studentPages } from '@/components/layout/student-nav'
import type { SearchOutcome } from '../search-actions'
import {
  SEARCH_LIMITS, buildSections, cleanSearchText, createLatestRunner, defaultOptionId, failedSourcesMessage, moveActive,
  type AddKind, type LatestAnswer, type SearchOption,
} from '../search-domain'
import styles from './search-panel.module.css'

const PAGES = [...NAV_GROUPS.flatMap((group) => group.links), SETTINGS_LINK]
const STUDENT_PAGES = studentPages()
const TYPING_PAUSE_MS = 200

type SearchPanelProps = {
  text: string
  onTextChange: (text: string) => void
  search: (query: string) => Promise<SearchOutcome>
  onAdd: (kind: AddKind) => void
  onClose: () => void
  inputRef: RefObject<HTMLInputElement | null>
  /** True when this panel replaced the add form. On first open the dialog itself places the focus. */
  takeFocus: boolean
  /** The simpler layout: its own page names, and one way to add. */
  simpler: boolean
}

function useSearch(query: string, search: SearchPanelProps['search']) {
  const [answer, setAnswer] = useState<LatestAnswer<SearchOutcome> | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [runner] = useState(() => createLatestRunner(search, setAnswer))

  // Clearing the box drops the old results, so they cannot show under the next search.
  if (query === '' && answer !== null) setAnswer(null)

  useEffect(() => {
    if (query === '') {
      runner.cancel()
      return
    }
    const timer = setTimeout(() => runner.request(query), TYPING_PAUSE_MS)
    return () => clearTimeout(timer)
  }, [query, attempt, runner])
  useEffect(() => () => runner.cancel(), [runner])

  const retry = () => {
    setAnswer(null)
    setAttempt((count) => count + 1)
  }
  return { answer, searching: query !== '' && answer?.input !== query, retry }
}

export function SearchPanel({ text, onTextChange, search, onAdd, onClose, inputRef, takeFocus, simpler }: SearchPanelProps) {
  const router = useRouter()
  const baseId = useId()
  const listRef = useRef<HTMLDivElement>(null)
  const query = cleanSearchText(text)
  const { answer, searching, retry } = useSearch(query, search)
  const [chosenId, setChosenId] = useState<string | null>(null)

  useEffect(() => {
    if (takeFocus) inputRef.current?.focus()
  }, [takeFocus, inputRef])

  const outcome = answer?.ok ? answer.value : null
  const response = outcome?.ok ? outcome.response : null
  const sections = useMemo(() => buildSections(query, simpler ? STUDENT_PAGES : PAGES, response, simpler), [query, response, simpler])
  const options = sections.flatMap((section) => section.options)
  const activeId = options.some((option) => option.id === chosenId) ? chosenId : defaultOptionId(sections, searching)
  const found = options.filter((option) => option.kind === 'link').length

  let problem: string | null = null
  if (!searching && answer) {
    if (!outcome) problem = 'Search did not answer. You may be offline or signed out.'
    else if (!outcome.ok) problem = outcome.reason === 'signed-out' ? 'You are signed out, so only pages are listed.' : 'Search is not available right now, so only pages are listed.'
    else problem = failedSourcesMessage(outcome.response)
  }

  const domId = (id: string) => `${baseId}-${id}`

  function open(option: SearchOption) {
    if (option.kind === 'add') return onAdd(option.addKind)
    onClose()
    router.push(option.href)
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    // Enter and arrows belong to the input method while it is composing a word.
    if (event.nativeEvent.isComposing) return
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const next = moveActive(options.map((option) => option.id), activeId, event.key)
      setChosenId(next)
      if (next) document.getElementById(domId(next))?.scrollIntoView({ block: 'nearest' })
    } else if (event.key === 'Enter') {
      event.preventDefault()
      const option = options.find((entry) => entry.id === activeId)
      if (option) open(option)
    }
  }

  function onLinkClick(event: MouseEvent) {
    if (!event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) onClose()
  }

  return (
    <>
      <input
        ref={inputRef}
        className={styles.input}
        type="text"
        role="combobox"
        aria-label="Search everything, or choose something to add"
        aria-expanded="true"
        aria-controls={domId('list')}
        aria-autocomplete="list"
        aria-activedescendant={activeId ? domId(activeId) : undefined}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        enterKeyHint="go"
        placeholder={simpler ? 'Search' : 'Search, or add something'}
        value={text}
        onChange={(event) => {
          onTextChange(event.target.value)
          setChosenId(null)
          listRef.current?.scrollTo({ top: 0 })
        }}
        onKeyDown={onKeyDown}
      />
      <p className={styles.status} role="status">
        {query === '' ? 'Tasks, habits, goals, notes, library and more.'
          : searching ? 'Searching…'
            : found > 0 ? `${found} ${found === 1 ? 'result' : 'results'}`
              : problem ? 'No results.' : 'Nothing found. You can add it instead.'}
      </p>
      {problem ? (
        <div className={styles.problem} role="alert">
          <span>{problem}</span>
          {outcome && !outcome.ok && outcome.reason === 'signed-out'
            ? <Link href="/login" onClick={onLinkClick}>Sign in</Link>
            : <button type="button" onClick={() => { retry(); inputRef.current?.focus() }}>Try again</button>}
        </div>
      ) : null}
      <div ref={listRef} id={domId('list')} className={styles.list} role="listbox" aria-label="Results" aria-busy={searching} tabIndex={-1}>
        {sections.map((section) => (
          <div key={section.id} role="group" aria-labelledby={domId(`label-${section.id}`)} className={styles.group}>
            <p id={domId(`label-${section.id}`)} className={styles.label}>
              {section.label}{section.more ? ` (first ${SEARCH_LIMITS.perType}, keep typing to narrow)` : ''}
            </p>
            {section.options.map((option) => {
              const shared = {
                id: domId(option.id),
                role: 'option',
                'aria-selected': option.id === activeId,
                tabIndex: -1,
                className: styles.option,
                onMouseMove: () => setChosenId(option.id),
              } as const
              return option.kind === 'add'
                ? <button key={option.id} type="button" {...shared} onClick={() => onAdd(option.addKind)}><span className={styles.title}>{option.title}</span></button>
                : (
                  <Link key={option.id} href={option.href} prefetch={false} {...shared} onClick={onLinkClick}>
                    <span className={styles.title}>{option.title}</span>
                    {option.detail ? <span className={styles.detail}>{option.detail}</span> : null}
                  </Link>
                )
            })}
          </div>
        ))}
      </div>
    </>
  )
}
