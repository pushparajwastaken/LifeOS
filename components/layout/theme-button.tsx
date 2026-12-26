'use client'

import { Moon, Sun } from 'lucide-react'
import { useTheme } from 'next-themes'
import { useSyncExternalStore } from 'react'
import styles from './app-shell.module.css'

const subscribeToNothing = () => () => {}

/** The server cannot know the theme, so the first render matches the server and the real theme follows. */
export function ThemeButton() {
  const { resolvedTheme, setTheme } = useTheme()
  const mounted = useSyncExternalStore(subscribeToNothing, () => true, () => false)
  const isDark = mounted && resolvedTheme === 'dark'

  return (
    <button className={styles.themeButton} type="button" onClick={() => setTheme(isDark ? 'light' : 'dark')} aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}>
      {isDark ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
    </button>
  )
}
