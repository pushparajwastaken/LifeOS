import { expect, test } from '@playwright/test'

const ID = '11111111-1111-4111-8111-111111111111'

for (const path of ['/groups', `/groups/${ID}`, `/groups/join/${ID}`]) {
  test(`signed-out request for ${path} goes to sign in and remembers the page`, async ({ request, baseURL }) => {
    const response = await request.get(path, { maxRedirects: 0 })
    expect(response.status()).toBe(307)
    const location = new URL(response.headers().location, baseURL)
    expect(location.pathname).toBe('/login')
    expect(location.searchParams.get('next')).toBe(path)
  })
}

test('a signed-out visitor sees no group name, and the sign-in form keeps the invitation', async ({ page }) => {
  await page.goto(`/groups/join/${ID}`)
  await expect(page.getByRole('button', { name: /^sign in$/i })).toBeVisible()
  await expect(page.getByRole('heading', { name: /^sign in$/i })).toBeVisible()
  await expect(page.locator('form input[name="next"]')).toHaveValue(`/groups/join/${ID}`)
})
