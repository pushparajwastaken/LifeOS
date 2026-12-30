// Signs up throwaway users, only ever in the local Supabase stack.
import { randomBytes } from 'node:crypto'

export const isLocalProject = (url: string) => URL.canParse(url) && ['127.0.0.1', 'localhost'].includes(new URL(url).hostname)

export async function signUpLocalUser({ url, key, label }: { url: string; key: string; label: string }): Promise<{ email: string; password: string }> {
  if (!isLocalProject(url)) throw new Error('Refusing to create test users on a project that is not local.')
  const email = `qa-e2e-${label}-${randomBytes(4).toString('hex')}@lifeos-local.test`
  const password = randomBytes(18).toString('base64url')
  const response = await fetch(`${url}/auth/v1/signup`, {
    method: 'POST',
    headers: { apikey: key, 'content-type': 'application/json' },
    body: JSON.stringify({ email, password, data: { display_name: `QA ${label.toUpperCase()}` } }),
  })
  const body = await response.json()
  if (!response.ok || !body.access_token) throw new Error(`Sign-up failed for user ${label}: ${response.status} ${body.error_code ?? body.msg ?? ''}`)
  return { email, password }
}
