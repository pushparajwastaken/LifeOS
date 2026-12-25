'use client'

import { usePathname } from 'next/navigation'
import { useEffect } from 'react'
import { searchEverythingAction } from '@/features/search/search-actions'
import { isSignInPath, ownerLeft } from '../command-owner'
import { getQuickAddTimeZoneAction, quickAddAction } from '../quick-add-actions'
import { changeOwner, useOwnerEpoch } from './command-button'
import { CommandDialog, type CommandActions } from './command-dialog'

const ACTIONS: CommandActions = { search: searchEverythingAction, add: quickAddAction, readTimeZone: getQuickAddTimeZoneAction }

/**
 * Search and quick add: Ctrl+K (Cmd+K on a Mac) or a CommandButton. Mounted once, in the root layout, which survives
 * signing out. The key gives the next user a new dialog, without the last one's drafts or time zone.
 */
export function CommandCenter() {
  const pathname = usePathname()
  const epoch = useOwnerEpoch()
  useEffect(() => {
    if (isSignInPath(pathname)) changeOwner(ownerLeft)
  }, [pathname])
  return <CommandDialog key={epoch} actions={ACTIONS} />
}
