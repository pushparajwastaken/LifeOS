import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Locator } from '@playwright/test'

const PUBLIC_PATHS = ['/', '/login', '/sign-up', '/forgot-password', '/update-password', '/sign-up-success']
const WCAG_AA = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

for (const path of PUBLIC_PATHS) {
  for (const colorScheme of ['light', 'dark'] as const) {
    test(`${path} has no automated WCAG AA violations (${colorScheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
      // LifeOS starts in light whatever the browser prefers, so the theme is chosen as its button would.
      await page.addInitScript((theme) => localStorage.setItem('theme', theme), colorScheme)
      await page.goto(path)
      await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${colorScheme}\\b`))
      const { violations } = await new AxeBuilder({ page }).withTags(WCAG_AA).analyze()
      const summary = violations.map(({ id, help, nodes }) => ({ id, help, targets: nodes.map((node) => node.target.join(' ')) }))
      expect(summary).toEqual([])
    })
  }

  test(`${path} does not scroll sideways at 375px`, async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 })
    await page.goto(path)
    const { scrollWidth, clientWidth } = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }))
    expect(scrollWidth).toBeLessThanOrEqual(clientWidth)

    // Clipped overflow does not scroll, so also check that every visible control is fully on screen.
    const controls = page.locator('a:visible, button:visible, input:visible')
    for (const box of await controls.evaluateAll((elements) => elements.map((element) => {
      const { left, right } = element.getBoundingClientRect()
      return { control: element.outerHTML.slice(0, 80), left, right }
    }))) {
      expect(box.left, box.control).toBeGreaterThanOrEqual(0)
      expect(box.right, box.control).toBeLessThanOrEqual(375)
    }
  })
}

const appearance = (locator: Locator) => locator.evaluate((element) => {
  // The ring may be drawn on the control or on the wrapper around it.
  return [element, element.parentElement!].map((node) => {
    const { outlineStyle, outlineWidth, outlineColor, boxShadow, borderColor } = getComputedStyle(node)
    return [outlineStyle, outlineWidth, outlineColor, boxShadow, borderColor].join('|')
  }).join('\n')
})

test('the sign-in form works from the keyboard with a visible focus indicator', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/login')
  const controls = [
    page.getByRole('textbox', { name: /email/i }),
    page.getByLabel(/^password/i),
    page.getByRole('link', { name: /forgot password/i }),
    page.getByRole('button', { name: /^sign in$/i }),
  ]
  const unfocused = await Promise.all(controls.map(appearance))

  await controls[0].focus()
  for (const [index, control] of controls.entries()) {
    if (index > 0) await page.keyboard.press('Tab')
    await expect(control).toBeFocused()
    await expect.poll(() => appearance(control), { message: 'focus must change how the control looks' }).not.toBe(unfocused[index])
  }

  await page.keyboard.press('Enter')
  await expect(controls[0]).toBeFocused()
})
