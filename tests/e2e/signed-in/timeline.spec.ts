import { expect, test } from '@playwright/test'
import { AUTH_FILE } from '../support/auth-file'
import { readStaging } from '../support/staging'

const staging = readStaging()

test.skip(!staging.ready, staging.ready ? '' : staging.reason)
test.use({ storageState: staging.ready ? AUTH_FILE : undefined })

test('plan a repeating block, change it, skip a day and delete the series', async ({ page }) => {
  const title = `E2E block ${Date.now()}${Math.floor(Math.random() * 1000)}`
  await page.goto('/planner')
  await page.getByRole('link', { name: /^timeline$/i }).click()
  await expect(page).toHaveURL(/view=timeline/)

  await page.locator('summary').filter({ hasText: /add block/i }).click()
  await page.getByRole('textbox', { name: /^title$/i }).fill(title)
  await page.getByLabel(/start time/i).fill('10:00')
  await page.getByLabel(/length/i).fill('45')
  for (const day of await page.getByRole('group', { name: /repeat on/i }).getByRole('checkbox').all()) await day.check()
  await page.getByRole('button', { name: /^add block$/i }).click()
  const entry = page.getByRole('listitem').getByRole('link', { name: new RegExp(title) })
  await expect(entry).toContainText(/repeats every day/i)

  // An edit reaches the other days of the series too.
  await entry.click()
  await expect(page.getByRole('heading', { name: /edit repeating block/i })).toBeFocused()
  await page.getByRole('textbox', { name: /^title$/i }).fill(`${title} changed`)
  await page.getByRole('button', { name: /save whole series/i }).click()
  await expect(entry).toContainText('changed')
  await page.getByRole('link', { name: /^next day$/i }).click()
  await expect(page).toHaveURL(/view=timeline&date=/)
  await expect(entry).toContainText('changed')

  // Skipping changes this day only, and can be undone.
  await entry.click()
  await page.getByRole('button', { name: /^skip .* only$/i }).click()
  await expect(entry).toHaveCount(0)
  await page.getByRole('button', { name: new RegExp(`put back.*${title}`, 'i') }).click()
  await expect(entry).toBeVisible()

  await entry.click()
  await page.getByRole('checkbox', { name: /delete every day/i }).check()
  await page.getByRole('button', { name: /delete whole series/i }).click()
  await expect(entry).toHaveCount(0)
  await page.getByRole('link', { name: /^today$/i }).click()
  await expect(entry).toHaveCount(0)
})
