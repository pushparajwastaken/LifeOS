import { expect, test } from '@playwright/test'

const PRIVATE_PATHS = [
  '/', '/tasks', '/habits', '/planner', '/calendar', '/physical', '/intellectual', '/academic', '/professional',
  '/communication', '/goals', '/quests', '/learning', '/library', '/library/import', '/knowledge', '/reviews',
  '/analytics', '/settings', '/settings/calendar', '/settings/export',
]

for (const path of PRIVATE_PATHS) {
  test(`signed-out request for ${path} is redirected to sign in`, async ({ request, baseURL }) => {
    const response = await request.get(path, { maxRedirects: 0 })
    expect(response.status()).toBe(307)
    expect(new URL(response.headers().location, baseURL).pathname).toBe('/login')
  })
}

test('a signed-out visitor who opens a private page lands on the sign-in form', async ({ page }) => {
  await page.goto('/tasks')
  await expect(page).toHaveURL(/\/login(\?|$)/)
  await expect(page.getByRole('button', { name: /^sign in$/i })).toBeVisible()
})
