import { expect, type Page } from '@playwright/test'

/** Saves the classic layout for the signed-in user. The shared test users need it: their tests use the classic menu. */
export async function chooseClassicLayout(page: Page) {
  await page.goto('/settings')
  const toClassic = page.getByRole('button', { name: /go back to the classic layout/i })
  const toSimpler = page.getByRole('button', { name: /use the simpler layout/i })
  await expect(toClassic.or(toSimpler)).toBeVisible()
  if (await toSimpler.isVisible()) return
  await toClassic.click()
  await expect(page).toHaveURL(/notice=layout-off/)
}
