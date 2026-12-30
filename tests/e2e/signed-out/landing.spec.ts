import { expect, test } from '@playwright/test'
import { LANDING_HEADLINE, STUDENT_LANDING } from '../support/landing'

test('a signed-out visitor sees the landing page at / without being redirected', async ({ page }) => {
  const response = await page.goto('/')
  expect(response?.status()).toBe(200)
  expect(response?.request().redirectedFrom()).toBeNull()
  await expect(page).toHaveURL((url) => url.pathname === '/')
  await expect(page.getByRole('heading', { level: 1, name: LANDING_HEADLINE })).toBeVisible()
})

test('/welcome sends everyone to /', async ({ request, baseURL }) => {
  const response = await request.get('/welcome', { maxRedirects: 0 })
  expect(response.status()).toBe(307)
  expect(new URL(response.headers().location, baseURL).pathname).toBe('/')
})

test('the landing page leads to both forms, and their name leads back', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: /^create account$/i }).first().click()
  await expect(page).toHaveURL(/\/sign-up$/)
  await page.getByRole('link', { name: /^lifeos$/i }).click()
  await expect(page).toHaveURL((url) => url.pathname === '/')
  await page.getByRole('link', { name: /^sign in$/i }).first().click()
  await expect(page).toHaveURL(/\/login$/)
})

for (const viewport of [{ width: 1280, height: 720 }, { width: 375, height: 812 }]) {
  test(`the menu names every section and marks the one being read (${viewport.width}px wide)`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await page.goto('/')
    const menu = page.getByRole('navigation', { name: /^sections$/i })
    await expect(menu.getByRole('link')).toHaveText([/^try it$/i, /^features$/i, /^your data$/i, /^get started$/i])
    await expect(menu.locator('[aria-current]')).toHaveCount(0)

    for (const name of [/^try it$/i, /^features$/i, /^your data$/i, /^get started$/i]) {
      await menu.getByRole('link', { name }).click()
      await expect(page.getByRole('region', { name }).getByRole('heading', { level: 2, name })).toBeInViewport({ ratio: 1 })
      await expect(menu.getByRole('link', { name })).toHaveAttribute('aria-current', 'true')
      await expect(menu.locator('[aria-current]')).toHaveCount(1)
      await expect(menu.getByRole('link', { name })).toBeInViewport({ ratio: 1 })
    }
  })
}

test('the student’s sample day works from the keyboard, says what changed and saves nothing', async ({ page }) => {
  test.skip(!STUDENT_LANDING, 'This build shows the classic landing page')
  await page.goto('/')
  const preview = page.getByRole('group', { name: /sample day/i })
  const status = preview.getByRole('status')
  const sent: string[] = []
  page.on('request', (request) => { if (request.method() !== 'GET') sent.push(request.url()) })
  await expect(preview).toContainText('Maths final in 12 days')

  await preview.getByRole('button', { name: /^start biology essay$/i }).press('Enter')
  await expect(status).toHaveText('Biology essay: timer started.')
  await expect(preview).toContainText('Biology essay 2 min')
  await preview.getByRole('button', { name: /^start maths problem set$/i }).press('Enter')
  await expect(status).toHaveText('A timer is already running.')
  await preview.getByRole('button', { name: /^stop$/i }).press('Enter')
  await expect(status).toHaveText(/^biology essay: \d+ min saved\.$/i)
  await expect(preview.locator(':focus')).toHaveText(/min saved\.$/)

  // A ticked row disappears, so focus moves to the list's heading instead of getting lost.
  await preview.getByRole('button', { name: /^mark biology essay done$/i }).press('Enter')
  await expect(preview.getByRole('heading', { name: /^then$/i })).toBeFocused()
  await preview.getByRole('button', { name: /^mark done: maths problem set$/i }).press('Enter')
  await expect(preview.getByRole('button', { name: /^mark done: read chapter 4$/i })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(status).toHaveText('Read chapter 4: done. All done for today.')
  await expect(preview.getByRole('button', { name: /^start again$/i })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(preview.getByRole('button', { name: /^start biology essay$/i })).toBeVisible()

  expect(sent).toEqual([])
})

test('the preview works from the keyboard, says what changed and saves nothing', async ({ page }) => {
  test.skip(STUDENT_LANDING, 'This build shows the students’ landing page')
  await page.goto('/')
  const preview = page.getByRole('group', { name: /sample day/i })
  const status = preview.getByRole('status')
  const sent: string[] = []
  page.on('request', (request) => { if (request.method() !== 'GET') sent.push(request.url()) })

  await preview.getByRole('button', { name: /^mark done: send the rent receipt$/i }).press('Enter')
  await expect(status).toHaveText(/send the rent receipt: done\. now: book the dentist/i)
  const next = preview.getByRole('button', { name: /^mark done: book the dentist$/i })
  await expect(next).toBeFocused()

  // A ticked row disappears, so focus moves to the list's heading instead of getting lost.
  await preview.getByRole('button', { name: /^mark outline the talk done$/i }).press('Enter')
  await expect(preview.getByText('Outline the talk', { exact: true })).toHaveCount(0)
  await expect(preview.getByRole('heading', { name: /^next$/i })).toBeFocused()

  await preview.getByRole('button', { name: /^mark complete: stretch$/i }).press('Enter')
  await expect(preview.getByText('2 of 3 done')).toBeVisible()
  const undo = preview.getByRole('button', { name: /^undo stretch$/i })
  await expect(undo).toBeFocused()
  await undo.press('Enter')
  await expect(preview.getByText('1 of 3 done')).toBeVisible()
  await expect(preview.getByRole('button', { name: /^mark complete: stretch$/i })).toBeFocused()

  await next.press('Enter')
  await preview.getByRole('button', { name: /^mark done: return library books$/i }).press('Enter')
  await expect(preview.getByText(/^nothing waiting$/i)).toBeVisible()
  const again = preview.getByRole('button', { name: /^start again$/i })
  await expect(again).toBeFocused()
  await again.press('Enter')
  await expect(preview.getByRole('button', { name: /^mark done: send the rent receipt$/i })).toBeVisible()

  expect(sent).toEqual([])
})

test('search engines and link previews can read what they need without signing in', async ({ request, page }) => {
  const robots = await request.get('/robots.txt', { maxRedirects: 0 })
  expect(robots.status()).toBe(200)
  expect(await robots.text()).toMatch(/Allow: \/\s[\s\S]*Sitemap: http.*\/sitemap\.xml/)
  const sitemap = await request.get('/sitemap.xml', { maxRedirects: 0 })
  expect(sitemap.status()).toBe(200)
  expect((await sitemap.text()).match(/<loc>/g)).toHaveLength(1)

  await page.goto('/')
  await expect(page).toHaveTitle(STUDENT_LANDING ? 'LifeOS: homework, study timer and exams in one app' : 'LifeOS: tasks, habits and plans in one app')
  await expect(page.locator('meta[name="robots"][content*="noindex"]')).toHaveCount(0)
  const canonical = await page.locator('link[rel="canonical"]').getAttribute('href')
  expect(new URL(canonical!).pathname).toBe('/')
  const image = new URL((await page.locator('meta[property="og:image"]').getAttribute('content'))!)
  expect(image.pathname).toMatch(STUDENT_LANDING ? /^\/share-students\.png$/ : /^\/opengraph-image/)
  const picture = await request.get(`${image.pathname}${image.search}`, { maxRedirects: 0 })
  expect(picture.status()).toBe(200)
  expect(picture.headers()['content-type']).toBe('image/png')
})
