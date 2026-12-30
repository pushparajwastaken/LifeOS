import { expect, test, type Page } from '@playwright/test'
import { isLocalProject, signUpLocalUser } from '../support/local-user'
import { readStaging } from '../support/staging'

const staging = readStaging()

test.skip(!staging.ready, staging.ready ? '' : staging.reason)
test.skip(staging.ready && !isLocalProject(staging.url), 'Signs up a new user, so it only runs on the local database')
test.use({ timezoneId: 'Asia/Kolkata' })

const zone = (page: Page) => page.getByRole('combobox', { name: /^timezone$/i })

test('a new account takes the timezone of its device, and a later choice of UTC stays', async ({ page }) => {
  if (!staging.ready) return
  const user = await signUpLocalUser({ url: staging.url, key: staging.anonKey, label: 'zone' })

  // Settings is the first page this account opens, so the list has to change while it is on screen.
  await page.goto('/settings')
  await page.getByRole('textbox', { name: /email/i }).fill(user.email)
  await page.getByLabel(/^password/i).fill(user.password)
  await page.getByRole('button', { name: /^sign in$/i }).click()
  await expect(page).toHaveURL(/\/settings$/)
  await expect(zone(page)).toHaveValue('Asia/Kolkata')
  await page.reload()
  await expect(zone(page)).toHaveValue('Asia/Kolkata')

  await zone(page).selectOption('UTC')
  await page.getByRole('button', { name: /^save profile$/i }).click()
  await expect(page).toHaveURL(/notice=profile-saved/)

  // Another page load sends the device's timezone again. It must be answered before looking.
  await page.goto('/tasks', { waitUntil: 'networkidle' })
  await page.goto('/settings')
  await expect(zone(page)).toHaveValue('UTC')
})
