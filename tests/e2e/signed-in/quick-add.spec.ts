import { expect, test, type Page } from '@playwright/test'
import { readStaging } from '../support/staging'

const staging = readStaging()
const second = { email: process.env.LIFEOS_TEST_USER_B_EMAIL ?? '', password: process.env.LIFEOS_TEST_USER_B_PASSWORD ?? '' }

test.skip(!staging.ready, staging.ready ? '' : staging.reason)
test.skip(!second.email || !second.password, 'Needs a second test user: LIFEOS_TEST_USER_B_EMAIL and LIFEOS_TEST_USER_B_PASSWORD')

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

test('an unsaved draft stays for its writer and never reaches the next user', async ({ page }) => {
  if (!staging.ready) return
  // The second user signs out here, because signing out ends every session of that user and the other tests share the first.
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
