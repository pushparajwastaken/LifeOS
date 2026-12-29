import { expect, test, type Page } from '@playwright/test'
import { readStaging } from '../support/staging'

const staging = readStaging()
// User B, because signing out ends every session of that user and the other tests are signed in as user A.
const email = process.env.LIFEOS_TEST_USER_B_EMAIL ?? ''
const password = process.env.LIFEOS_TEST_USER_B_PASSWORD ?? ''

test.skip(!staging.ready, staging.ready ? '' : staging.reason)
test.skip(!email || !password, 'Not set: LIFEOS_TEST_USER_B_EMAIL, LIFEOS_TEST_USER_B_PASSWORD')

const headline = (page: Page) => page.getByRole('heading', { level: 1, name: /plan your whole day in one app/i })
const greeting = (page: Page) => page.getByRole('heading', { level: 1, name: /^good (morning|afternoon|evening)/i })

test('/ is the landing page before signing in, Home while signed in, and the landing page again after signing out', async ({ page }) => {
  await page.goto('/')
  await expect(headline(page)).toBeVisible()
  await page.getByRole('link', { name: /^sign in$/i }).first().click()
  await page.getByRole('textbox', { name: /email/i }).fill(email)
  await page.getByLabel(/^password/i).fill(password)
  await page.getByRole('button', { name: /^sign in$/i }).click()

  await expect(page).toHaveURL((url) => url.pathname === '/')
  await expect(greeting(page)).toBeVisible()
  await expect(headline(page)).toHaveCount(0)

  // The landing page was opened at the same address, so an old copy must not come back.
  await page.getByRole('link', { name: /^tasks$/i }).first().click()
  await expect(page).toHaveURL(/\/tasks$/)
  await page.getByRole('link', { name: /^home$/i }).first().click()
  await expect(greeting(page)).toBeVisible()
  await page.goto('/tasks')
  await page.goBack()
  await expect(greeting(page)).toBeVisible()
  await page.goto('/welcome')
  await expect(greeting(page)).toBeVisible()

  await page.getByRole('button', { name: /^sign out$/i }).click()
  await expect(page).toHaveURL(/\/login$/)
  await page.goto('/')
  await expect(headline(page)).toBeVisible()
  await expect(greeting(page)).toHaveCount(0)
})
