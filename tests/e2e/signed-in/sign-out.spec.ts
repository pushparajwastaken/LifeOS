import { expect, test, type Page } from '@playwright/test'
import { LANDING_HEADLINE } from '../support/landing'
import { readStaging } from '../support/staging'

// Every test that signs out belongs in this file. Signing out ends every session of that user, so these tests use the
// second user (the others share the first) and run one after the other: two at once would sign each other out.
test.describe.configure({ mode: 'default' })

const staging = readStaging()
const second = { email: process.env.LIFEOS_TEST_USER_B_EMAIL ?? '', password: process.env.LIFEOS_TEST_USER_B_PASSWORD ?? '' }

test.skip(!staging.ready, staging.ready ? '' : staging.reason)
test.skip(!second.email || !second.password, 'Needs a second test user: LIFEOS_TEST_USER_B_EMAIL and LIFEOS_TEST_USER_B_PASSWORD')

const headline = (page: Page) => page.getByRole('heading', { level: 1, name: LANDING_HEADLINE })
const greeting = (page: Page) => page.getByRole('heading', { level: 1, name: /^good (morning|afternoon|evening)/i })

async function signIn(page: Page, user: { email: string; password: string }) {
  await page.getByRole('textbox', { name: /email/i }).fill(user.email)
  await page.getByLabel(/^password/i).fill(user.password)
  await page.getByRole('button', { name: /^sign in$/i }).click()
  await expect(page).toHaveURL((url) => url.pathname === '/')
}

async function openNote(page: Page) {
  await page.getByRole('button', { name: /^search or add$/i }).click()
  await page.getByRole('option', { name: /^add a note$/i }).click()
  const dialog = page.getByRole('dialog')
  return { title: dialog.getByRole('textbox', { name: /^title/i }), body: dialog.getByRole('textbox', { name: /^note/i }) }
}

test('/ is the landing page before signing in, Home while signed in, and the landing page again after signing out', async ({ page }) => {
  await page.goto('/')
  await expect(headline(page)).toBeVisible()
  await page.getByRole('link', { name: /^sign in$/i }).first().click()
  await signIn(page, second)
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

test('an unsaved draft stays for its writer and never reaches the next user', async ({ page }) => {
  if (!staging.ready) return
  await page.goto('/login')
  await signIn(page, second)
  const draft = await openNote(page)
  await draft.title.fill('Private title')
  await draft.body.fill('Private text')
  await page.keyboard.press('Escape')

  await page.getByRole('complementary').getByRole('link', { name: /^tasks$/i }).click()
  await expect(page).toHaveURL(/\/tasks$/)
  const kept = await openNote(page)
  await expect(kept.title).toHaveValue('Private title')
  await expect(kept.body).toHaveValue('Private text')
  await page.keyboard.press('Escape')

  await page.getByRole('complementary').getByRole('button', { name: /^sign out$/i }).click()
  await expect(page).toHaveURL(/\/login$/)
  await signIn(page, staging)
  const next = await openNote(page)
  await expect(next.title).toHaveValue('')
  await expect(next.body).toHaveValue('')
})
