import { expect, test, type Locator, type Page } from '@playwright/test'

const email = (page: Page) => page.getByRole('textbox', { name: /email/i })
const password = (page: Page) => page.getByLabel(/^password/i)
const button = (page: Page, name: RegExp) => page.getByRole('button', { name })

/** Skips the browser's own checks, so the message comes from the server action. */
async function submitWithoutBrowserChecks(submit: Locator) {
  await submit.evaluate((element: HTMLButtonElement) => { element.form!.noValidate = true })
  await submit.click()
}

test.describe('sign in', () => {
  test.beforeEach(({ page }) => page.goto('/login'))

  test('shows the form and links to the other forms', async ({ page }) => {
    await expect(email(page)).toBeVisible()
    await expect(password(page)).toHaveAttribute('type', 'password')
    await expect(button(page, /^sign in$/i)).toBeEnabled()
    await page.getByRole('link', { name: /forgot password/i }).click()
    await expect(page).toHaveURL(/\/forgot-password$/)
    await page.goto('/login')
    await page.getByRole('link', { name: /create an account/i }).click()
    await expect(page).toHaveURL(/\/sign-up$/)
  })

  test('an empty form is not sent and focus moves to the email field', async ({ page }) => {
    await button(page, /^sign in$/i).click()
    await expect(email(page)).toBeFocused()
    expect(await email(page).evaluate((input: HTMLInputElement) => input.validity.valueMissing)).toBe(true)
  })

  test('the server rejects an invalid email address', async ({ page }) => {
    await email(page).fill('not-an-email')
    await password(page).fill('some-password')
    await submitWithoutBrowserChecks(button(page, /^sign in$/i))
    await expect(page.getByRole('alert').filter({ hasText: /valid email/i })).toBeVisible()
    await expect(page).toHaveURL(/\/login$/)
  })
})

test.describe('sign up', () => {
  test.beforeEach(({ page }) => page.goto('/sign-up'))

  test('shows the form', async ({ page }) => {
    await expect(page.getByRole('textbox', { name: /name/i })).toBeVisible()
    await expect(email(page)).toBeVisible()
    await expect(password(page)).toHaveAttribute('type', 'password')
    await expect(button(page, /^create account$/i)).toBeEnabled()
  })

  test('the browser and the server both reject a short password', async ({ page }) => {
    await email(page).fill('someone@example.test')
    await password(page).pressSequentially('short')
    const submit = button(page, /^create account$/i)
    await submit.click()
    await expect(password(page)).toBeFocused()
    expect(await password(page).evaluate((input: HTMLInputElement) => input.validity.tooShort)).toBe(true)

    await submitWithoutBrowserChecks(submit)
    await expect(page.getByRole('alert').filter({ hasText: /at least 8 characters/i })).toBeVisible()
  })
})

test.describe('forgot password', () => {
  test.beforeEach(({ page }) => page.goto('/forgot-password'))

  test('shows the form', async ({ page }) => {
    await expect(email(page)).toBeVisible()
    await expect(button(page, /^send recovery link$/i)).toBeEnabled()
  })

  test('the server rejects an invalid email address', async ({ page }) => {
    await email(page).fill('someone@nowhere')
    await submitWithoutBrowserChecks(button(page, /^send recovery link$/i))
    await expect(page.getByRole('alert').filter({ hasText: /valid email/i })).toBeVisible()
  })
})
