// Whose text the search and quick add dialog is holding. The dialog outlives page changes and signing out, so it
// starts over, under a new epoch, whenever that person may have changed. Pure TypeScript (node:test loads it).

export type CommandOwner = { user: string | null; epoch: number }

export const NO_OWNER: CommandOwner = { user: null, epoch: 0 }

/** A page of this user is on screen. The first user known keeps what was typed while their page was still loading. */
export function ownerSeen(current: CommandOwner, user: string): CommandOwner {
  if (current.user === user) return current
  return { user, epoch: current.user === null ? current.epoch : current.epoch + 1 }
}

/** The tab is at a sign-in page, so whoever comes next may be someone else. */
export const ownerLeft = (current: CommandOwner): CommandOwner => ({ user: null, epoch: current.epoch + 1 })

export const isSignInPath = (pathname: string) => pathname === '/login' || pathname === '/sign-up'
