'use client'

import { searchEverythingAction } from '@/features/search/search-actions'
import { getQuickAddTimeZoneAction, quickAddAction } from '../quick-add-actions'
import { CommandDialog, type CommandActions } from './command-dialog'

const ACTIONS: CommandActions = { search: searchEverythingAction, add: quickAddAction, readTimeZone: getQuickAddTimeZoneAction }

/** Search and quick add: Ctrl+K (Cmd+K on a Mac) or a CommandButton. Mounted once, in the root layout. */
export function CommandCenter() {
  return <CommandDialog actions={ACTIONS} />
}
