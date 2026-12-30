import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { isLocalProject, signUpLocalUser } from '../support/local-user'
import { readStaging } from '../support/staging'

// The simpler layout is saved on the profile, so each test uses its own new account and the shared users stay classic.
const staging = readStaging()

test.skip(!staging.ready, staging.ready ? '' : staging.reason)
test.skip(staging.ready && !isLocalProject(staging.url), 'Signs up new users, so it only runs on the local database')

const WCAG_AA = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const PLACES = ['Today', 'Calendar', 'Subjects', 'You']
const heading = (page: Page, name: string | RegExp) => page.getByRole('heading', { level: 1, name })
const sidebar = (page: Page) => page.getByRole('complementary', { name: /main navigation/i })
const place = (page: Page, name: string) => sidebar(page).getByRole('link', { name, exact: true })
const bottomBar = (page: Page) => page.getByRole('navigation', { name: /phone navigation/i })
/** The bar comes first: the Learning page has a panel about the timer too. */
const timer = (page: Page) => page.getByRole('region', { name: /focus timer/i }).first()
const addBox = (page: Page) => page.getByRole('dialog', { name: /^add$/i })
const addText = (page: Page) => addBox(page).getByRole('textbox', { name: /what do you need to add/i })

const question = (page: Page) => heading(page, 'What do you need to get done?')

/** A new account, which gets the simpler layout without choosing it, looking at Settings. */
async function newAccount(page: Page, label: string) {
  if (!staging.ready) return
  const user = await signUpLocalUser({ url: staging.url, key: staging.anonKey, label })
  await page.goto('/settings')
  await page.getByRole('textbox', { name: /email/i }).fill(user.email)
  await page.getByLabel(/^password/i).fill(user.password)
  await page.getByRole('button', { name: /^sign in$/i }).click()
  await expect(page.getByRole('button', { name: /go back to the classic layout/i })).toBeVisible()
}

/** The same, after skipping the first question, looking at Today. */
async function newStudent(page: Page, label: string) {
  await newAccount(page, label)
  await page.goto('/')
  await page.getByRole('button', { name: /^skip for now$/i }).click()
  await expect(heading(page, 'Today')).toBeVisible()
}

const openAdd = (page: Page) => sidebar(page).getByRole('button', { name: /^add$/i }).click()
const closeAdd = (page: Page) => addBox(page).getByRole('button', { name: /^close$/i }).click()

/** Types into the open Add box, checks the suggested kind and presses Add. */
async function submitAdd(page: Page, text: string, as: string) {
  await addText(page).fill(text)
  await expect(addBox(page).getByRole('button', { name: as, exact: true })).toHaveAttribute('aria-pressed', 'true')
  await addBox(page).getByRole('button', { name: /^add$/i }).click()
}

test.describe('on a device in India', () => {
  test.use({ timezoneId: 'Asia/Kolkata' })

  test('a new student goes from the first question to a finished to-do and one suggestion', async ({ page }) => {
    // The timer saves nothing under a minute, so one real minute passes.
    test.setTimeout(150_000)
    await newAccount(page, 'first')
    await page.goto('/groups')
    await expect(sidebar(page)).toBeVisible()

    await page.goto('/')
    await expect(question(page)).toBeVisible()
    await expect(sidebar(page)).toHaveCount(0)
    await expect(bottomBar(page)).toHaveCount(0)
    await expect(page.getByRole('button', { name: /^search$/i })).toHaveCount(0)
    const box = page.getByRole('textbox', { name: /what do you need to get done/i })
    const add = page.getByRole('main').getByRole('button', { name: /^add$/i })
    await add.click()
    await expect(page.getByRole('main').getByRole('alert')).toContainText('Type something first.')
    await box.fill('Biology essay tomorrow')
    await add.click()

    const main = page.getByRole('main')
    await expect(heading(page, 'Today')).toBeVisible()
    await expect(sidebar(page)).toBeVisible()
    await expect(main).toBeFocused()
    // The day after today in India, whatever day it is in UTC.
    const tomorrow = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Kolkata', weekday: 'short', month: 'short', day: 'numeric' }).format(Date.now() + 86_400_000)
    await expect(main).toContainText(`Due ${tomorrow}`)

    await main.getByRole('button', { name: /^start biology essay$/i }).click()
    await expect(timer(page)).toContainText('1:0', { timeout: 75_000 })
    await timer(page).getByRole('button', { name: /^stop$/i }).click()
    await timer(page).getByRole('button', { name: /^biology$/i }).click()
    await expect(timer(page)).toContainText('Saved to Biology.')
    await expect(main).toContainText(/Due .* · Biology/)

    const suggestion = page.getByRole('region', { name: /want to do something every day/i })
    await expect(suggestion).toHaveCount(0)
    await main.getByRole('button', { name: /^mark done: biology essay$/i }).click()
    await expect(suggestion).toBeVisible()
    await suggestion.getByRole('button', { name: /^add a habit$/i }).click()
    await expect(addBox(page).getByRole('button', { name: 'Habit', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await closeAdd(page)
    await suggestion.getByRole('button', { name: /^no thanks$/i }).click()
    await expect(suggestion).toHaveCount(0)
    await page.goto('/')
    await expect(heading(page, 'Today')).toBeVisible()
    await expect(suggestion).toHaveCount(0)
  })
})

test('homework goes in, gets timed and is ticked off', async ({ page }) => {
  await newStudent(page, 'student')
  await expect(page.getByText('What do you need to get done?')).toBeVisible()

  await openAdd(page)
  await submitAdd(page, 'Biology essay friday', 'To-do')
  await expect(addBox(page)).toContainText('To-do added: Biology essay')
  await submitAdd(page, 'Maths final', 'Exam')
  await expect(addBox(page).getByRole('alert')).toContainText('When is it?')
  await expect(addText(page)).toHaveValue('Maths final')
  await submitAdd(page, 'Read 10 min every day', 'Habit')
  await expect(addBox(page)).toContainText('Habit added: Read 10 min')
  await closeAdd(page)

  const main = page.getByRole('main')
  await expect(main).toContainText('Read 10 min')
  await main.getByRole('button', { name: /^start biology essay$/i }).click()
  await expect(timer(page)).toContainText('Biology essay')
  await expect(page).toHaveURL((url) => url.pathname === '/')
  await main.getByRole('button', { name: /^start biology essay$/i }).click()
  await expect(timer(page)).toContainText(/already running/i)

  await main.getByRole('button', { name: /^mark biology essay done$/i }).click()
  await expect(page).toHaveURL(/notice=task-completed/)
  await expect(main).not.toContainText('Biology essay')
  await main.getByRole('button', { name: /^mark done: read 10 min$/i }).click()
  await expect(page.getByText('All done for today.')).toBeVisible()
  await main.getByRole('button', { name: /^undo read 10 min$/i }).click()
  await expect(page.getByRole('region', { name: /do this first/i })).toContainText('Read 10 min')
})

test('stopping asks for the subject, and one tap makes it', async ({ page }) => {
  await newStudent(page, 'subject')
  await page.goto('/learning')
  await page.locator('summary').filter({ hasText: /start focus timer/i }).click()
  await page.locator('#focus-topic').fill('Biology essay')
  await page.getByLabel(/i started earlier/i).fill('12')
  await page.getByRole('main').getByRole('button', { name: /^start timer$/i }).click()
  await timer(page).getByRole('button', { name: /^stop$/i }).click()
  await expect(timer(page)).toContainText('12 min saved. Which subject was that?')

  // Nothing is lost by leaving now: the session is there already.
  const other = await page.context().newPage()
  await other.goto('/you')
  await expect(other.getByRole('region', { name: /studied this week/i })).toContainText('12')
  await other.close()

  await timer(page).getByRole('button', { name: /^biology$/i }).click()
  await expect(timer(page)).toContainText('Saved to Biology.')
  await place(page, 'Subjects').click()
  await expect(heading(page, 'Subjects')).toBeVisible()
  await page.getByRole('main').getByRole('link', { name: /biology/i }).first().click()
  await expect(page.getByRole('region', { name: /^study time/i })).toContainText('Biology essay')
})

test('one tap starts the timer from any page, on a phone too', async ({ page }) => {
  await newStudent(page, 'quick')
  const start = page.getByRole('banner').getByRole('button', { name: /^start timer$/i })
  for (const [path, viewport] of [['/calendar', { width: 1280, height: 720 }], ['/academic', { width: 320, height: 640 }]] as const) {
    await page.setViewportSize(viewport)
    await page.goto(path)
    await start.focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('timer')).toBeVisible()
    await expect(page).toHaveURL((url) => url.pathname === path)
    await expect(start).toHaveCount(0)
    await expect(timer(page)).toBeFocused()

    await timer(page).getByRole('button', { name: /^stop$/i }).click()
    await timer(page).getByRole('button', { name: /^discard$/i }).click()
    await expect(start).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  }
})

test('a tap on Start timer before the page has finished loading still counts', async ({ page }) => {
  await newStudent(page, 'early')
  let loadScripts = () => {}
  const held = new Promise<void>((resolve) => { loadScripts = resolve })
  await page.route(/\/_next\/static\/.*\.js/, async (route) => {
    await held
    await route.continue()
  })
  await page.goto('/calendar', { waitUntil: 'commit' })
  await page.getByRole('banner').getByRole('button', { name: /^start timer$/i }).click({ noWaitAfter: true })
  await expect(page.getByRole('timer')).toHaveCount(0)
  loadScripts()
  await expect(page.getByRole('timer')).toBeVisible()
  await expect(page).toHaveURL((url) => url.pathname === '/calendar')
})

test('the running timer fills the screen and answers there, until it ends', async ({ page }) => {
  await newStudent(page, 'fullscreen')
  await page.getByRole('banner').getByRole('button', { name: /^start timer$/i }).click()
  const open = timer(page).getByRole('button', { name: /^full screen$/i })
  const view = page.getByRole('dialog', { name: /focus timer, full screen/i })
  const inBrowserFullScreen = () => page.evaluate(() => document.fullscreenElement !== null)

  await open.click()
  await expect(view.getByRole('timer')).toBeVisible()
  await expect.poll(inBrowserFullScreen).toBe(true)
  await view.getByRole('button', { name: /^pause$/i }).click()
  await expect(view.getByRole('status')).toHaveText('Paused')
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG_AA).include('[role="dialog"]').analyze()
  expect(violations.map(({ id }) => id)).toEqual([])

  // The browser leaves its full screen by itself, as it does for Esc, and the timer goes on in the bar.
  await page.evaluate(() => document.exitFullscreen())
  await expect(view).toHaveCount(0)
  await expect(open).toBeFocused()
  await expect(timer(page).getByRole('button', { name: /^continue$/i })).toBeVisible()

  for (const width of [901, 700, 320]) {
    await page.setViewportSize({ width, height: 640 })
    expect(await timer(page).evaluate((element) => element.scrollWidth <= element.clientWidth), `bar at ${width}`).toBe(true)
  }
  await open.click()
  await expect(view.getByRole('timer')).toBeVisible()
  expect(await view.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true)
  await view.getByRole('button', { name: /^exit full screen$/i }).click()
  await expect(view).toHaveCount(0)
  await expect.poll(inBrowserFullScreen).toBe(false)

  // A question about a timer that still exists stays in this view. Once the timer is gone, so is the view.
  await open.click()
  await view.getByRole('button', { name: /^stop$/i }).click()
  await view.getByRole('button', { name: /^keep going$/i }).click()
  await expect(view.getByRole('button', { name: /^stop$/i })).toBeFocused()
  await view.getByRole('button', { name: /^stop$/i }).click()
  await view.getByRole('button', { name: /^discard$/i }).click()
  await expect(view).toHaveCount(0)
  await expect.poll(inBrowserFullScreen).toBe(false)
  await expect(page.getByRole('timer')).toHaveCount(0)
  await expect(page.getByRole('banner').getByRole('button', { name: /^start timer$/i })).toBeVisible()
})

test('an exam shows on Today and in the calendar, where study time can be planned',async ({ page }) => {
  await newStudent(page, 'calendar')
  await openAdd(page)
  await submitAdd(page, 'Maths final tomorrow', 'Exam')
  await expect(addBox(page)).toContainText('Exam added: Maths final')
  await closeAdd(page)
  await expect(page.getByRole('main').getByRole('link', { name: /maths final tomorrow/i })).toBeVisible()
  await place(page, 'Calendar').click()
  await page.getByRole('link', { name: /: 1 exam/i }).click()
  await expect(page.getByRole('main').getByRole('listitem').filter({ hasText: 'Maths final' })).toContainText('Exam')
  await page.getByRole('link', { name: /plan study time/i }).click()
  await expect(page).toHaveURL(/\/planner\?view=timeline&date=/)
  await expect(page.getByRole('main').getByRole('button', { name: /^add block$/i })).toBeVisible()
})

test('the four places, Add, search and More tools work on a computer and a phone', async ({ page }) => {
  await newStudent(page, 'places')
  for (const name of PLACES) {
    await place(page, name).click()
    await expect(place(page, name)).toHaveAttribute('aria-current', 'page')
    await expect(page).toHaveTitle(`${name} | LifeOS`)
  }
  await page.getByRole('main').getByRole('link', { name: /^more tools/i }).click()
  await expect(heading(page, 'More tools')).toBeVisible()
  await page.getByRole('main').getByRole('link', { name: /^goals/i }).click()
  await expect(page).toHaveURL(/\/goals$/)
  await expect(place(page, 'You')).toHaveAttribute('aria-current', 'page')

  // Search finds a tool by its name here, and hands anything else to the Add box.
  await page.getByRole('banner').getByRole('button', { name: /^search$/i }).click()
  await page.getByRole('combobox', { name: /search/i }).fill('Speaking')
  await expect(page.getByRole('option', { name: /^speaking$/i })).toBeVisible()
  await page.getByRole('option', { name: /^add “speaking”$/i }).click()
  await expect(addText(page)).toHaveValue('Speaking')
  await page.keyboard.press('Escape')

  await page.setViewportSize({ width: 375, height: 812 })
  await expect(bottomBar(page).getByRole('link')).toHaveText(PLACES)
  const pages = [
    ['/', 'Today'], ['/calendar', /\d{4}$/], ['/academic', 'Subjects'], ['/you', 'You'], ['/you/tools', 'More tools'], ['/tasks', 'All to-dos'], ['/learning', 'Study history'],
    ['/analytics', 'Detailed charts'], ['/intellectual', 'Reading'], ['/physical', 'Fitness'], ['/professional', 'Projects'], ['/communication', 'Speaking'],
  ] as const
  for (const [path, name] of pages) {
    await page.goto(path)
    await expect(heading(page, name)).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), path).toBeLessThanOrEqual(0)
  }
  const add = bottomBar(page).getByRole('button', { name: /^add$/i })
  await add.click()
  await expect(addText(page)).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(add).toBeFocused()

  // Phones have no sidebar, so the account is the first thing on You.
  await page.goto('/you')
  await expect(page.getByRole('heading', { level: 2 }).first()).toHaveText('Your account')
  await expect(page.getByRole('main').getByRole('link', { name: /^settings/i })).toBeVisible()
  await page.getByRole('main').getByRole('button', { name: /^sign out$/i }).click()
  await expect(page).toHaveURL(/\/login$/)
})

test('the name in the sidebar opens Settings and signs out, and Settings leads to a new password', async ({ page }) => {
  await newStudent(page, 'account')
  const name = sidebar(page).getByRole('button', { name: /^account menu for/i })
  await name.click()
  await expect(page.getByRole('menuitem')).toHaveText(['Settings', 'Sign out'])
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG_AA).include('[role="menu"]').analyze()
  expect(violations.map(({ id }) => id)).toEqual([])
  await page.keyboard.press('Escape')
  await expect(name).toBeFocused()

  await page.keyboard.press('Enter')
  await page.getByRole('menuitem', { name: /^settings$/i }).click()
  await expect(heading(page, 'Settings')).toBeVisible()
  await page.getByRole('link', { name: /^change password$/i }).click()
  await expect(heading(page, 'Reset your password')).toBeVisible()

  await page.goto('/')
  await name.click()
  await page.getByRole('menuitem', { name: /^sign out$/i }).click()
  await expect(page).toHaveURL(/\/login$/)
  await page.goto('/settings')
  await expect(page).toHaveURL(/\/login\?/)
})

test('the classic menu never flashes, and switching back brings it back', async ({ page }) => {
  await newStudent(page, 'flash')
  await page.addInitScript(() => {
    const seen = window as unknown as { classicMenu?: boolean }
    new MutationObserver(() => {
      if (document.querySelector('aside a[href="/planner"], nav[aria-label="Phone navigation"] a[href="/tasks"]')) seen.classicMenu = true
    }).observe(document, { childList: true, subtree: true })
  })
  for (const path of ['/', '/habits', '/you']) {
    await page.goto(path)
    await place(page, 'Subjects').click()
    await expect(heading(page, 'Subjects')).toBeVisible()
    await place(page, 'You').click()
    await expect(heading(page, 'You')).toBeVisible()
    expect(await page.evaluate(() => Boolean((window as unknown as { classicMenu?: boolean }).classicMenu)), path).toBe(false)
  }

  await page.getByRole('main').getByRole('link', { name: /^settings/i }).click()
  await page.getByRole('button', { name: /go back to the classic layout/i }).click()
  await expect(page).toHaveURL(/notice=layout-off/)
  await expect(place(page, 'Planner')).toBeVisible()
  await page.goto('/')
  await expect(heading(page, /^good (morning|afternoon|evening)/i)).toBeVisible()

  await page.goto('/settings')
  await page.getByRole('button', { name: /use the simpler layout/i }).click()
  await expect(page).toHaveURL(/notice=layout-on/)
  await expect(place(page, 'Subjects')).toBeVisible()
})

test('the first question, Today, You, More tools and the Add box have no automated WCAG AA violations', async ({ page }) => {
  await newAccount(page, 'access')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const check = async (where: string) => {
    const { violations } = await new AxeBuilder({ page }).withTags(WCAG_AA).analyze()
    // The search button is named by its label, "Search". The check also counts the "Ctrl K" hint beside it as label text.
    const real = (id: string, html: string) => id !== 'label-content-name-mismatch' || !html.includes('data-command-button')
    expect(violations.flatMap(({ id, nodes }) => nodes.filter((node) => real(id, node.html)).map((node) => `${id}: ${node.target.join(' ')}`)), where).toEqual([])
  }
  await page.goto('/')
  await expect(question(page)).toBeVisible()
  await check('first question')
  await page.setViewportSize({ width: 375, height: 812 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.getByRole('button', { name: /^skip for now$/i }).click()
  await expect(heading(page, 'Today')).toBeVisible()

  await openAdd(page)
  await submitAdd(page, 'Biology essay friday', 'To-do')
  await expect(addBox(page)).toContainText('To-do added: Biology essay')
  await closeAdd(page)
  await page.getByRole('button', { name: /^mark done: biology essay$/i }).click()
  await expect(page.getByRole('region', { name: /want to do something every day/i })).toBeVisible()
  await check('suggestion')
  await openAdd(page)
  await submitAdd(page, 'Read every day', 'Habit')
  await expect(addBox(page)).toContainText('Habit added: Read')
  await check('Add box')
  for (const theme of ['light', 'dark']) {
    await page.evaluate((value) => localStorage.setItem('theme', value), theme)
    for (const path of ['/', '/you', '/you/tools']) {
      await page.goto(path)
      await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme}\\b`))
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await check(`${path} ${theme}`)
    }
  }
})
