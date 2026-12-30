import { expect, test as setup, type Page } from '@playwright/test'
import { AUTH_FILE } from './support/auth-file'
import { chooseClassicLayout } from './support/classic-layout'
import { readStaging } from './support/staging'

const staging = readStaging()
const second = { email: process.env.LIFEOS_TEST_USER_B_EMAIL ?? '', password: process.env.LIFEOS_TEST_USER_B_PASSWORD ?? '' }

async function signIn(page: Page, user: { email: string; password: string }) {
  await page.goto('/login')
  await page.getByRole('textbox', { name: /email/i }).fill(user.email)
  await page.getByLabel(/^password/i).fill(user.password)
  await page.getByRole('button', { name: /^sign in$/i }).click()
  await expect(page).toHaveURL((url) => url.pathname === '/')
}

setup('sign in as the disposable staging user', async ({ page }) => {
  setup.skip(!staging.ready, staging.ready ? '' : staging.reason)
  if (!staging.ready) return

  await signIn(page, staging)
  await chooseClassicLayout(page)
  await page.context().storageState({ path: AUTH_FILE })
})

setup('give the second user the classic layout', async ({ page }) => {
  setup.skip(!staging.ready, staging.ready ? '' : staging.reason)
  setup.skip(!second.email || !second.password, 'Needs a second test user: LIFEOS_TEST_USER_B_EMAIL and LIFEOS_TEST_USER_B_PASSWORD')

  await signIn(page, second)
  await chooseClassicLayout(page)
})
