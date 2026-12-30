// What the sign-in screen checks and says, in the website's words. No React Native imports, so node:test loads it.
import type { AuthError } from './neon-auth'

export type SignInMode = 'in' | 'up' | 'code' | 'reset'
type Entered = { email: string; password: string; code: string }

export const cleanEmail = (email: string) => email.trim().toLowerCase()
export const cleanCode = (code: string) => code.replace(/\s/g, '')

/** What is wrong with the form, or null when it can be sent. */
export function problemWith(mode: SignInMode, { email, password, code }: Entered): string | null {
  const address = cleanEmail(email)
  const good = address.length <= 254 && /^[^\s@]+@[^\s@]+$/.test(address)
  if (mode === 'code') return !good ? 'Enter a valid email address.' : /^\d{4,10}$/.test(cleanCode(code)) ? null : 'Enter the code from the email. It only has digits.'
  if (mode === 'reset') return good ? null : 'Enter a valid email address.'
  if (!good || !password) return 'Enter a valid email address and password.'
  if (mode === 'up' && password.length < 8) return 'Use a password with at least 8 characters.'
  return mode === 'up' && password.length > 128 ? 'Choose a shorter password.' : null
}

export function messageFor(mode: SignInMode, { code, status }: AuthError): string {
  if (code === 'unavailable') return 'LifeOS could not be reached. Check your connection and try again.'
  if (status === 429) return 'Too many attempts. Wait a moment, then try again.'
  if (mode === 'code') return 'That code is wrong or has expired. Check it, or send a new one.'
  if (mode === 'reset') return 'We could not process your request right now. Please try again shortly.'
  if (mode === 'up') {
    if (/^PASSWORD_/.test(code)) return 'Please choose a stronger password.'
    if (code === 'INVALID_EMAIL') return 'Please enter a valid email address.'
    // An existing address gets the general answer, as on the website, so the form can't be used to look people up.
    return 'Unable to create your account. Please try again.'
  }
  return status === 401 ? 'Invalid email or password.' : 'Something went wrong. Please try again.'
}
