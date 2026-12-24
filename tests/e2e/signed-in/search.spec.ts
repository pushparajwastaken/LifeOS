import { expect, test } from '@playwright/test'
import { AUTH_FILE } from '../support/auth-file'
import { readStaging } from '../support/staging'

const staging = readStaging()

test.skip(!staging.ready, staging.ready ? '' : staging.reason)
test.use({ storageState: staging.ready ? AUTH_FILE : undefined })

const SCREENS = [
  { name: 'desktop', viewport: { width: 1280, height: 800 } },
  { name: 'phone', viewport: { width: 390, height: 844 } },
]

for (const { name, viewport } of SCREENS) {
  test(`search opens, finds a page and clears on a ${name}`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await page.goto('/')
    // The shell holds two buttons; only one may be visible on any screen.
    const trigger = page.getByRole('button', { name: /^search or add$/i })
    await expect(trigger).toHaveCount(1)
    await trigger.click()

    const box = page.getByRole('combobox', { name: /search everything/i })
    await expect(box).toBeFocused()
    await box.fill('habits')
    const result = page.getByRole('option', { name: /^habits$/i })
    await expect(result).toBeVisible()
    await box.fill('')
    await expect(page.getByRole('option', { name: /^add a task$/i })).toBeVisible()

    await box.fill('habits')
    await result.click()
    await expect(page).toHaveURL(/\/habits$/)
  })
}

test('the keyboard shortcut opens one search dialog', async ({ page }) => {
  await page.goto('/tasks')
  await expect(page.getByRole('button', { name: /^search or add$/i })).toBeVisible()
  // Right after a full load the page is visible before its scripts run, so the first press can be too early.
  await expect(async () => {
    await page.keyboard.press('ControlOrMeta+k')
    await expect(page.getByRole('dialog')).toHaveCount(1, { timeout: 500 })
  }).toPass({ timeout: 5000 })
})

test('search opened while a page loads stays open, with its text', async ({ page }) => {
  await page.goto('/')
  await page.waitForLoadState('networkidle')
  await page.getByRole('complementary').getByRole('link', { name: /^tasks$/i }).click()
  await page.getByText(/^loading your tasks/i).waitFor()
  await page.keyboard.press('ControlOrMeta+k')
  const box = page.getByRole('combobox', { name: /search everything/i })
  await box.fill('hab')
  await expect(page).toHaveTitle(/tasks/i)
  await expect(page.getByText(/^loading your tasks/i)).toHaveCount(0)
  await expect(box).toHaveValue('hab')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: /^search or add$/i })).toBeFocused()
})

test('Home explains a task that could not be updated or repeated', async ({ page }) => {
  await page.goto('/?notice=task-unchanged')
  await expect(page.getByText(/task had already changed/i)).toBeVisible()
  await page.goto('/?notice=task-complete-repeat-failed')
  await expect(page.getByText(/next one could not be created/i)).toBeVisible()
})
