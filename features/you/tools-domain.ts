// What the You page and "More tools" link to in the simpler layout. Pure TypeScript (node:test loads it).

/** `sources` are the tables that show whether someone uses the tool. */
export type Tool = { name: string; href: string; about: string; sources: readonly string[] }

export const TOOLS: readonly Tool[] = [
  { name: 'Goals', href: '/goals', about: 'Something to reach by a date, with steps on the way.', sources: ['goals'] },
  { name: 'Notes', href: '/knowledge', about: 'Everything you wrote down, in one list.', sources: ['knowledge_notes'] },
  { name: 'Habits', href: '/habits', about: 'Things to do every day or on chosen days.', sources: ['habits'] },
  { name: 'Reading', href: '/intellectual', about: 'The books you read and how far you are.', sources: ['books'] },
  { name: 'Library', href: '/library', about: 'Links you want to keep.', sources: ['learning_resources'] },
  { name: 'Fitness', href: '/physical', about: 'Workouts, runs, sleep and weight.', sources: ['workouts', 'running_sessions', 'sleep_logs', 'body_metrics'] },
  { name: 'Projects', href: '/professional', about: 'Bigger work, coding time and what you finished.', sources: ['projects', 'coding_sessions', 'dsa_logs', 'shipping_logs'] },
  { name: 'Speaking', href: '/communication', about: 'Practice for talks and videos.', sources: ['speaking_sessions', 'videos'] },
  { name: 'Side quests', href: '/quests', about: 'Something you are curious about, outside your courses.', sources: ['side_quests'] },
]

export function sortTools(tools: readonly Tool[], used: ReadonlySet<string>): { inUse: Tool[]; others: Tool[] } {
  return { inUse: tools.filter((tool) => used.has(tool.href)), others: tools.filter((tool) => !used.has(tool.href)) }
}

export type YouLink = { label: string; href: string; about: string }
export type YouSection = { id: string; heading: string; links: readonly YouLink[] }

/** Comes first on the You page, which adds the email address and Sign out. */
export const ACCOUNT_SECTION: YouSection = {
  id: 'account', heading: 'Your account',
  links: [{ label: 'Settings', href: '/settings', about: 'Your name, password, timezone, sharing, layout and data.' }],
}

export const YOU_SECTIONS: readonly YouSection[] = [
  ACCOUNT_SECTION,
  {
    id: 'progress', heading: 'Your progress',
    links: [
      { label: 'Weekly review', href: '/reviews', about: 'Look back at the week and plan the next one.' },
      { label: 'Study history', href: '/learning', about: 'Every study session. Add one you forgot to time.' },
      { label: 'Detailed charts', href: '/analytics', about: 'Your last weeks in charts.' },
    ],
  },
  {
    id: 'friends', heading: 'Study with friends',
    links: [
      { label: 'Study groups', href: '/groups', about: 'See who is studying now. You join with an invitation.' },
      { label: 'Leaderboard', href: '/leaderboard', about: 'Compare study time. You are on it only if you choose to be.' },
    ],
  },
  {
    id: 'more', heading: 'More',
    links: [
      { label: 'More tools', href: '/you/tools', about: 'Goals, notes, habits, reading, fitness and others.' },
    ],
  },
]
