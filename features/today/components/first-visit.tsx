'use client'

import { useRef } from 'react'
import page from '@/components/layout/page.module.css'
import { getAddContextAction } from '@/features/add/add-actions'
import { AddForm, type AddActions } from '@/features/add/components/add-form'
import { SubmitButton } from '@/features/quests/components/submit-button'
import { readAfterSettling } from '@/features/settings/components/device-timezone-store'
import { addFirstItemAction, finishWelcomeAction } from '../welcome-actions'
import s from './today.module.css'

/** All a new student sees: one question and one box. Adding something, or skipping, brings Today and the menu. */
export function FirstVisit({ userEmail, problem }: { userEmail: string; problem?: string }) {
  const inputRef = useRef<HTMLInputElement>(null)
  const actions: AddActions = {
    add: addFirstItemAction,
    // A new account is still on UTC, and "friday" must be the student's Friday.
    readContext: () => readAfterSettling(userEmail, getAddContextAction),
  }
  return (
    <div className={s.firstVisit}>
      <h1 id="first-visit-question">What do you need to get done?</h1>
      {problem ? <p className={page.errorNotice} role="alert">{problem}</p> : null}
      {/* This box disappears once Today shows, so the focus moves to the page itself. */}
      <AddForm actions={actions} inputRef={inputRef} labelledBy="first-visit-question" onAdded={() => document.getElementById('main-content')?.focus()} />
      <form action={finishWelcomeAction}><SubmitButton variant="ghost" className={s.skip} pendingLabel="One moment…">Skip for now</SubmitButton></form>
    </div>
  )
}
