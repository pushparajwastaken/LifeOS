/** A folded create form opens when the last submit failed (so its error shows) or when the list is still empty. */
export function addPanelOpen(notice: { tone: 'info' | 'error' } | null | undefined, isEmpty = false): boolean {
  return notice?.tone === 'error' || isEmpty
}
