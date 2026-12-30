import { readFile } from 'node:fs/promises'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { createClient } from '@supabase/supabase-js'
import { AUTH_FILE } from '../support/auth-file'
import { readStaging } from '../support/staging'

const staging = readStaging()

test.skip(!staging.ready, staging.ready ? '' : staging.reason)
test.use({ storageState: staging.ready ? AUTH_FILE : undefined })

// Most records are left behind on purpose: deleting the disposable user removes them (docs/TESTING.md).
const unique = (label: string) => `${label} ${Date.now()}${Math.floor(Math.random() * 1000)}`

/** Create forms are folded; open one unless the page already shows it. */
async function openForm(page: Page, trigger: RegExp, field: Locator) {
  const toggle = page.locator('summary, button').filter({ hasText: trigger }).first()
  // While the page still loads, an open form looks closed too, and a click would then close it.
  await expect(toggle).toBeVisible()
  if (!(await field.isVisible())) await toggle.click()
  await expect(field).toBeVisible()
}

test('add and complete a task', async ({ page }) => {
  const title = unique('E2E task')
  await page.goto('/tasks')
  const form = page.getByRole('region', { name: /add task/i })
  const field = form.getByRole('textbox', { name: /^task$/i })
  await openForm(page, /add task/i, field)
  await field.fill(title)
  await form.getByRole('button', { name: /add task/i }).click()

  const complete = page.getByRole('button', { name: new RegExp(`${title}.*done`, 'i') })
  await complete.click()
  await expect(complete).toHaveCount(0)
  await page.goto('/tasks?view=done')
  await expect(page.getByRole('button', { name: new RegExp(`reopen.*${title}`, 'i') })).toBeVisible()
})

test('create a habit and check in', async ({ page }) => {
  const name = unique('E2E habit')
  await page.goto('/habits')
  const field = page.getByRole('textbox', { name: /^habit name$/i })
  await openForm(page, /design another habit|build your first habit/i, field)
  await field.fill(name)
  await page.getByRole('button', { name: /^create habit$/i }).click()

  await expect(page).toHaveURL(/\/habits\/[0-9a-f-]+/)
  await expect(page.getByRole('heading', { name: new RegExp(name, 'i') }).first()).toBeVisible()
  await page.getByRole('button', { name: /^mark complete$/i }).click()
  const completed = page.getByRole('button', { name: /^completed$/i })
  await expect(completed).toBeVisible()
  await page.reload()
  await expect(completed).toBeVisible()
})

/** An open to-do with a date would become due, and then rank first in the integration test of Home. */
async function deletePlannedTasks() {
  if (!staging.ready) return
  const db = createClient(staging.url, staging.anonKey, { auth: { persistSession: false } })
  const signIn = await db.auth.signInWithPassword({ email: staging.email, password: staging.password })
  expect(signIn.error).toBeNull()
  const { error } = await db.from('tasks').delete().eq('user_id', signIn.data.user!.id).like('title', 'E2E plan %')
  expect(error).toBeNull()
}

test('plan a day', async ({ page }) => {
  const title = unique('E2E plan')
  await page.goto('/planner')
  await page.getByRole('textbox', { name: /new task for this day/i }).fill(title)
  await page.getByRole('button', { name: /^add$/i }).click()

  const moveOn = page.getByRole('button', { name: new RegExp(`move.*${title}.*next day`, 'i') })
  await moveOn.click()
  await expect(moveOn).toHaveCount(0)
  await page.getByRole('link', { name: /^next day$/i }).click()
  await expect(moveOn).toBeVisible()
  await deletePlannedTasks()
})

test('create a goal', async ({ page }) => {
  const title = unique('E2E goal')
  await page.goto('/goals')
  const form = page.getByRole('region', { name: /set a goal/i })
  const field = form.getByRole('textbox', { name: /^goal$/i })
  await openForm(page, /set a goal/i, field)
  await field.fill(title)
  await form.getByRole('button', { name: /create goal/i }).click()
  await expect(page).toHaveURL(/\/goals\/[0-9a-f-]+/)
  await expect(page.getByRole('heading', { name: new RegExp(title, 'i') })).toBeVisible()
})

test('add a note', async ({ page }) => {
  const title = unique('E2E note')
  await page.goto('/knowledge')
  const form = page.getByRole('region', { name: /write a note/i })
  const field = form.getByRole('textbox', { name: /^title$/i })
  await openForm(page, /write a note/i, field)
  await field.fill(title)
  await form.getByRole('textbox', { name: /^note$/i }).fill('Written by the end-to-end test.')
  await form.getByRole('button', { name: /save note/i }).click()
  await expect(page.getByText(/note saved/i)).toBeVisible()
  await page.goto('/knowledge')
  await expect(page.getByRole('link', { name: new RegExp(title, 'i') }).first()).toBeVisible()
})

test('log learning', async ({ page }) => {
  const topic = unique('E2E topic')
  await page.goto('/learning')
  const form = page.getByRole('region', { name: /log learning session/i })
  const field = form.getByRole('textbox', { name: /^topic$/i })
  await openForm(page, /log learning session/i, field)
  await field.fill(topic)
  await form.getByRole('spinbutton', { name: /duration/i }).fill('25')
  await form.getByRole('button', { name: /log session/i }).click()
  await expect(page.getByText(/learning session logged/i)).toBeVisible()
  await expect(page.getByText(new RegExp(topic, 'i')).first()).toBeVisible()
})

test('add a link', async ({ page }) => {
  const title = unique('E2E link')
  await page.goto('/library')
  const form = page.getByRole('region', { name: /add resource/i })
  const field = form.getByRole('textbox', { name: /^link$/i })
  await openForm(page, /add resource/i, field)
  await field.fill(`https://example.com/${title.replaceAll(' ', '-').toLowerCase()}`)
  await form.getByRole('textbox', { name: /^title$/i }).fill(title)
  await form.getByRole('button', { name: /save resource/i }).click()
  await expect(page.getByText(/resource saved/i)).toBeVisible()
  await page.goto('/library')
  await expect(page.getByRole('link', { name: new RegExp(title, 'i') }).first()).toBeVisible()
})

test('export data', async ({ page }) => {
  await page.goto('/settings')
  const downloading = page.waitForEvent('download')
  await page.getByRole('link', { name: /download my data/i }).click()
  const file = await (await downloading).path()
  const data = JSON.parse(await readFile(file, 'utf8')) as {
    format: string
    account: { email: string }
    tables: Record<string, { rows: unknown[]; error?: string }>
  }
  expect(data.format).toBe('lifeos-export')
  expect(data.account.email.toLowerCase()).toBe(staging.ready ? staging.email.toLowerCase() : '')
  expect(Object.keys(data.tables)).toContain('tasks')
  expect(Object.entries(data.tables).filter(([, table]) => table.error).map(([name]) => name)).toEqual([])
})
