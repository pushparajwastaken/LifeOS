import { expect, test, type Page } from '@playwright/test'
import { AUTH_FILE } from '../support/auth-file'
import { readStaging } from '../support/staging'

const staging = readStaging()

test.skip(!staging.ready, staging.ready ? '' : staging.reason)
test.use({ storageState: staging.ready ? AUTH_FILE : undefined })

const part = (page: Page, name: RegExp) => page.getByRole('region', { name })

test('a to-do and a note added from a subject show on its page', async ({ page }) => {
  const label = `${Date.now()}${Math.floor(Math.random() * 1000)}`
  const subject = `E2E subject ${label}`

  await page.goto('/academic')
  const name = page.getByRole('textbox', { name: /^subject$/i })
  if (!(await name.isVisible())) await page.locator('summary').filter({ hasText: /add subject/i }).first().click()
  await name.fill(subject)
  await page.getByRole('button', { name: /^add subject$/i }).click()
  await expect(page).toHaveURL(/\/academic\/[0-9a-f-]+/)
  await expect(page.getByRole('heading', { level: 1, name: subject })).toBeVisible()
  const subjectPage = new URL(page.url()).pathname

  // Nothing is linked yet, so there are only the ways to add something.
  for (const empty of [/^to-dos/i, /^exams/i, /^revision cards/i, /^notes/i, /^marks/i, /^study time/i, /^topics/i, /^mistakes/i]) await expect(part(page, empty)).toHaveCount(0)

  await part(page, /add to this subject/i).getByRole('link', { name: /^to-do$/i }).click()
  const taskForm = part(page, /add task/i)
  await expect(taskForm.getByRole('combobox', { name: /^subject$/i }).locator('option:checked')).toHaveText(subject)
  await taskForm.getByRole('textbox', { name: /^task$/i }).fill(`E2E essay ${label}`)
  await taskForm.getByRole('button', { name: /add task/i }).click()
  await expect(page).toHaveURL(/notice=task-created/)

  await page.goto(subjectPage)
  await expect(part(page, /^to-dos/i).getByRole('link', { name: new RegExp(`E2E essay ${label}`) })).toBeVisible()

  await part(page, /add to this subject/i).getByRole('link', { name: /^note$/i }).click()
  const noteForm = part(page, /write a note/i)
  await expect(noteForm.getByRole('combobox', { name: /^subject$/i }).locator('option:checked')).toHaveText(subject)
  await noteForm.getByRole('textbox', { name: /^title$/i }).fill(`E2E summary ${label}`)
  await noteForm.getByRole('button', { name: /save note/i }).click()
  await expect(page).toHaveURL(/notice=note-created/)

  await page.goto(subjectPage)
  await expect(part(page, /^notes/i).getByRole('link', { name: new RegExp(`E2E summary ${label}`) })).toBeVisible()
  await expect(part(page, /^study time/i)).toHaveCount(0)

  // An empty part's form is folded in the add line, and moves to the part once something is in it.
  await part(page, /add to this subject/i).locator('summary').filter({ hasText: /^topic$/i }).click()
  await page.getByRole('textbox', { name: /^new topic$/i }).fill('Cells')
  await page.getByRole('button', { name: /^add topic$/i }).click()
  await expect(part(page, /^topics/i)).toContainText('Cells')
})
