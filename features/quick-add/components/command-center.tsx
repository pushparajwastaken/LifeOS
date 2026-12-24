'use client'

import { searchEverythingAction } from '@/features/search/search-actions'
import { getQuickAddTimeZoneAction, quickAddAction } from '../quick-add-actions'
import { CommandDialog, type CommandActions } from './command-dialog'

const ACTIONS: CommandActions = { search: searchEverythingAction, add: quickAddAction, readTimeZone: getQuickAddTimeZoneAction }

/** Search and quick add for the app shell: a button plus Ctrl+K (Cmd+K on a Mac). Two copies on one page share the shortcut. */
export function CommandCenter({ className }: { className?: string }) {
  return <CommandDialog actions={ACTIONS} className={className} />
}
