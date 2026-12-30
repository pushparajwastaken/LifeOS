// Loads the app's modules, and the website modules they share, in plain `node --test`. It maps imports the same way
// as metro.config.js: website code gets the app's stand-ins for Next.js.
import { existsSync } from 'node:fs'
import { createRequire, registerHooks } from 'node:module'
import { fileURLToPath } from 'node:url'

const { STAND_INS } = createRequire(import.meta.url)('../../stand-ins.js')
const MOBILE = new URL('../../', import.meta.url)
const ROOT = new URL('../', MOBILE)

registerHooks({
  resolve(specifier, context, next) {
    if (Object.hasOwn(STAND_INS, specifier)) return { url: new URL(STAND_INS[specifier], MOBILE).href, shortCircuit: true, format: 'module-typescript' }
    const alias = specifier.startsWith('@/') ? new URL(specifier.slice(2), ROOT) : null
    const relative = /^\.\.?\//.test(specifier) && context.parentURL?.startsWith('file:') ? new URL(specifier, context.parentURL) : null
    const target = alias ?? relative
    if (target && !existsSync(fileURLToPath(target)) && existsSync(fileURLToPath(`${target}.ts`))) return next(`${target}.ts`, context)
    return next(alias ? alias.href : specifier, context)
  },
})

/** Loads a file by its path from the `mobile` folder. */
export const load = (path) => import(new URL(path, MOBILE).href)
