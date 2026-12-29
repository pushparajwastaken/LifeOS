import { expect, test } from '@playwright/test'

const PROFILE = '/people/11111111-1111-4111-8111-111111111111'

for (const path of ['/leaderboard', '/leaderboard?period=week&kind=study', PROFILE, '/people/not-an-id']) {
  test(`signed-out request for ${path} is redirected to sign in`, async ({ request, baseURL }) => {
    const response = await request.get(path, { maxRedirects: 0 })
    expect(response.status()).toBe(307)
    const target = new URL(response.headers().location, baseURL)
    expect(target.pathname).toBe('/login')
    expect(target.searchParams.get('next')).toBe(path)
  })
}

for (const path of ['/login', '/sign-up']) {
  test(`${path} says that sharing is a choice`, async ({ page }) => {
    await page.goto(path)
    await expect(page.getByRole('main')).toContainText('private unless you choose to share')
  })
}
