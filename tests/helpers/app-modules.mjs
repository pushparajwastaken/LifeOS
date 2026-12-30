// Loads server-only app modules (services and actions) in plain `node --test`: resolves the `@/` alias and
// extensionless imports, and replaces the few Next.js modules they use with stubs.
import { existsSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { fileURLToPath } from 'node:url'

const ROOT = new URL('../../', import.meta.url)
const stub = (source) => `data:text/javascript,${encodeURIComponent(source)}`

const STUBS = {
  'server-only': stub(''),
  'next/cache': stub('export function revalidatePath() {}'),
  'next/headers': stub('export async function cookies() { if (!globalThis.__fakeCookies) throw new Error("set globalThis.__fakeCookies to use cookies in a unit test"); return globalThis.__fakeCookies } export async function headers() { return new Headers({ origin: "https://lifeos.test" }) }'),
  'next/navigation': stub(`
    export class RedirectSignal extends Error { constructor(url) { super('redirect to ' + url); this.url = url } }
    export function redirect(url) { throw new RedirectSignal(url) }
    export function unstable_rethrow(error) { if (error instanceof RedirectSignal) throw error }
  `),
  '@/lib/supabase/server': stub('export async function createClient() { return globalThis.__fakeSupabase }'),
}

registerHooks({
  resolve(specifier, context, next) {
    if (Object.hasOwn(STUBS, specifier)) return { url: STUBS[specifier], shortCircuit: true }
    if (specifier === 'next/server') return next('next/server.js', context)
    const fromApp =specifier.startsWith('@/') ? new URL(specifier.slice(2), ROOT) : null
    const relative = /^\.\.?\//.test(specifier) && context.parentURL?.startsWith('file:') ? new URL(specifier, context.parentURL) : null
    const target = fromApp ?? relative
    if (target && !existsSync(fileURLToPath(target)) && existsSync(fileURLToPath(`${target}.ts`))) return next(`${target}.ts`, context)
    return next(fromApp ? fromApp.href : specifier, context)
  },
})

export const load = (path) => import(new URL(path, ROOT).href)

/** Runs a server action against `client` and returns the path it redirects to. */
export async function runAction(action, client, fields) {
  const form = new FormData()
  for (const [name, value] of Object.entries(fields)) for (const item of [value].flat()) form.append(name, item)
  globalThis.__fakeSupabase = client
  try {
    await action(form)
  } catch (error) {
    if (typeof error?.url === 'string') return error.url
    throw error
  }
  return null
}
