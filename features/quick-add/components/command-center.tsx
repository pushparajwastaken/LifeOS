'use client'

import { usePathname } from 'next/navigation'
import { useEffect } from 'react'
import { addItemAction, getAddContextAction } from '@/features/add/add-actions'
import { openAddDialog } from '@/features/add/components/add-button'
import { AddDialog } from '@/features/add/components/add-dialog'
import type { AddActions } from '@/features/add/components/add-form'
import { searchEverythingAction } from '@/features/search/search-actions'
import { readAfterSettling } from '@/features/settings/components/device-timezone-store'
import { useLayout } from '@/features/settings/components/layout-store'
import { isSignInPath, ownerLeft } from '../command-owner'
import { getQuickAddTimeZoneAction, quickAddAction } from '../quick-add-actions'
import { changeOwner, currentUser, useOwnerEpoch } from './command-button'
import { CommandDialog, type CommandActions } from './command-dialog'

const ACTIONS: CommandActions = {
  search: searchEverythingAction,
  add: quickAddAction,
  // The dialog keeps the timezone it reads, so it must not read the one a new account is about to lose.
  readTimeZone: () => readAfterSettling(currentUser(), getQuickAddTimeZoneAction),
}

const ADD_ACTIONS: AddActions = {
  add: addItemAction,
  readContext: () => readAfterSettling(currentUser(), getAddContextAction),
}

/**
 * Search and quick add: Ctrl+K (Cmd+K on a Mac) or a CommandButton. The simpler layout has its own Add box, so there
 * the first one only searches. Mounted once, in the root layout, which survives
 * signing out. The key gives the next user a new dialog, without the last one's drafts or time zone.
 */
export function CommandCenter() {
  const pathname = usePathname()
  const epoch = useOwnerEpoch()
  useEffect(() => {
    if (isSignInPath(pathname)) changeOwner(ownerLeft)
  }, [pathname])
  const students = useLayout() === 'students'
  return (
    <>
      <CommandDialog key={`search-${epoch}`} actions={ACTIONS} onAddInstead={students ? openAddDialog : undefined} />
      <AddDialog key={`add-${epoch}`} actions={ADD_ACTIONS} />
    </>
  )
}
