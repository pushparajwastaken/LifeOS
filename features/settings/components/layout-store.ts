'use client'

import { useEffect, useSyncExternalStore } from 'react'
import { useOwnerEpoch } from '@/features/quick-add/components/command-button'
import type { Layout } from '../preferences-domain'

// Loading and error screens can't read the profile, so the last layout a page was given is kept here. It is forgotten
// when someone else may be using this tab (`epoch`, the same rule as the search dialog).

let known: { layout: Layout; epoch: number } | null = null
const listeners = new Set<() => void>()

function remember(layout: Layout, epoch: number) {
  if (known?.layout === layout && known.epoch === epoch) return
  known = { layout, epoch }
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

/** `given` when the page knows its layout, otherwise the last one in this tab, or null before there is one. */
export function useLayout(given?: Layout): Layout | null {
  const epoch = useOwnerEpoch()
  const remembered = useSyncExternalStore(subscribe, () => (known?.epoch === epoch ? known.layout : null), () => null)
  useEffect(() => {
    if (given) remember(given, epoch)
  }, [given, epoch])
  return given ?? remembered
}
