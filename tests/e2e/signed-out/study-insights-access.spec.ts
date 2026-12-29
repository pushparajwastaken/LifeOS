import { expect, test } from '@playwright/test'

test('signed-out request for /analytics/study is redirected to sign in and keeps the chosen period', async ({ request, baseURL }) => {
  const response = await request.get('/analytics/study?view=month&date=2026-11-01', { maxRedirects: 0 })
  expect(response.status()).toBe(307)
  const location = new URL(response.headers().location, baseURL)
  expect(location.pathname).toBe('/login')
  expect(location.searchParams.get('next')).toBe('/analytics/study?view=month&date=2026-11-01')
})
