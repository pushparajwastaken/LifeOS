import { Archivo, Geist_Mono } from 'next/font/google'

// The width axis is what makes the headings wide; without it `font-stretch` does nothing.
const archivo = Archivo({ subsets: ['latin'], axes: ['wdth'], variable: '--font-archivo', display: 'swap' })
const mono = Geist_Mono({ subsets: ['latin'], variable: '--font-geist-mono', display: 'swap' })

/** Shared by the root layout and `global-error`, which replaces the root layout when it renders. */
export const fontVariables = `${archivo.variable} ${mono.variable}`
