import { expect, test as setup } from '@playwright/test'
import { AUTH_FILE } from './support/auth-file'
import { readStaging } from './support/staging'

const staging = readStaging()

setup('sign in as the disposable staging user', async ({ page }) => {
  setup.skip(!staging.ready, staging.ready ? '' : staging.reason)
  if (!staging.ready) return

  await page.goto('/login')
  await page.getByRole('textbox', { name: /email/i }).fill(staging.email)
  await page.getByLabel(/^password/i).fill(staging.password)
  await page.getByRole('button', { name: /^sign in$/i }).click()
  await expect(page).toHaveURL((url) => url.pathname === '/')
  await page.context().storageState({ path: AUTH_FILE })
})
