// Decides whether the signed-in tests may run (local or staging database), and refuses production.
// Variable names are the ones documented in docs/TESTING.md. Never write their values to a file.

export const PRODUCTION_PROJECT_REF = 'qebolligppjfthobviqr'

const REQUIRED = [
  'LIFEOS_TEST_SUPABASE_URL',
  'LIFEOS_TEST_SUPABASE_ANON_KEY',
  'LIFEOS_TEST_USER_A_EMAIL',
  'LIFEOS_TEST_USER_A_PASSWORD',
] as const

type Env = Record<string, string | undefined>

export type Staging =
  | { ready: true; url: string; anonKey: string; email: string; password: string }
  | { ready: false; reason: string }

/** Legacy anon keys are JWTs that name their project, which catches a production key behind a custom domain. */
function projectRefInKey(key: string): string | null {
  const payload = key.split('.')[1]
  if (!payload) return null
  try {
    const claims: unknown = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'))
    return claims && typeof claims === 'object' && 'ref' in claims ? String(claims.ref) : null
  } catch {
    return null
  }
}

export function readStaging(env: Env = process.env): Staging {
  const url = env.LIFEOS_TEST_SUPABASE_URL ?? ''
  const anonKey = env.LIFEOS_TEST_SUPABASE_ANON_KEY ?? ''

  // Checked before anything else, so production is refused even when other variables are missing.
  const productionRefs = [PRODUCTION_PROJECT_REF, env.LIFEOS_PRODUCTION_PROJECT_REF].filter((ref): ref is string => Boolean(ref))
  const keyRef = projectRefInKey(anonKey)
  if (productionRefs.some((ref) => url.toLowerCase().includes(ref.toLowerCase()) || keyRef === ref)) {
    throw new Error('Refusing to run end-to-end tests against the production Supabase project.')
  }

  const missing = REQUIRED.filter((name) => !env[name])
  if (missing.length > 0) {
    return { ready: false, reason: `Signed-in tests need a local or staging database: see "Local database" in README.md. Not set: ${missing.join(', ')}` }
  }
  return { ready: true, url, anonKey, email: env.LIFEOS_TEST_USER_A_EMAIL!, password: env.LIFEOS_TEST_USER_A_PASSWORD! }
}
