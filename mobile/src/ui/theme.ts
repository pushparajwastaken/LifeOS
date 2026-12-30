import { useColorScheme } from 'react-native'

// The website's colours, from app/globals.css.
export const PALETTES = {
  light: { background: '#eef1ea', text: '#111111', card: '#ffffff', muted: '#4f544a', rule: '#c3c9bb', primary: '#ffd02f', onPrimary: '#111111', danger: '#c4261a' },
  dark: { background: '#141512', text: '#f2f3ee', card: '#1e201b', muted: '#b4b8ac', rule: '#4a4e43', primary: '#ffd02f', onPrimary: '#111111', danger: '#ff8a7d' },
} as const

export type Palette = (typeof PALETTES)[keyof typeof PALETTES]
export const usePalette = (): Palette => PALETTES[useColorScheme() === 'dark' ? 'dark' : 'light']
