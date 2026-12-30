import { DEFAULT_LAYOUT } from '../../../features/settings/preferences-domain'

/** Which landing page this build shows. It follows the layout a new account gets, and so do the tests. */
export const STUDENT_LANDING = DEFAULT_LAYOUT === 'students'

export const LANDING_HEADLINE = STUDENT_LANDING ? /know what to study next/i : /plan your whole day in one app/i
