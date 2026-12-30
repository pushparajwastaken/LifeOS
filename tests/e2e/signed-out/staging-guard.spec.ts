import { expect, test } from '@playwright/test'
import { signUpLocalUser } from '../support/local-user'
import { PRODUCTION_PROJECT_REF, readStaging } from '../support/staging'

const complete = {
  LIFEOS_TEST_SUPABASE_URL: 'https://staging-ref.supabase.co',
  LIFEOS_TEST_SUPABASE_ANON_KEY: 'not-a-real-key',
  LIFEOS_TEST_USER_A_EMAIL: 'a@example.test',
  LIFEOS_TEST_USER_A_PASSWORD: 'not-a-real-password',
}

test('refuses the production project by URL, even when other variables are missing', () => {
  expect(() => readStaging({ LIFEOS_TEST_SUPABASE_URL: `https://${PRODUCTION_PROJECT_REF}.supabase.co` })).toThrow(/production/)
})

test('refuses a production key behind another address', () => {
  const payload = Buffer.from(JSON.stringify({ ref: PRODUCTION_PROJECT_REF })).toString('base64url')
  expect(() => readStaging({ ...complete, LIFEOS_TEST_SUPABASE_ANON_KEY: `header.${payload}.signature` })).toThrow(/production/)
})

test('names what is missing', () => {
  const partial = readStaging({ ...complete, LIFEOS_TEST_USER_A_PASSWORD: undefined })
  expect(partial).toMatchObject({ ready: false, reason: expect.stringContaining('LIFEOS_TEST_USER_A_PASSWORD') })
})

test('new users are only ever signed up in a local database', async () => {
  for (const url of [`https://${PRODUCTION_PROJECT_REF}.supabase.co`, complete.LIFEOS_TEST_SUPABASE_URL, 'http://localhost.example.com', '']) {
    await expect(signUpLocalUser({ url, key: 'not-a-real-key', label: 'guard' }), url).rejects.toThrow(/not local/)
  }
})

test('accepts a staging or a local database', () => {
  expect(readStaging(complete).ready).toBe(true)
  expect(readStaging({ ...complete, LIFEOS_TEST_SUPABASE_URL: 'http://127.0.0.1:54321' }).ready).toBe(true)
})
