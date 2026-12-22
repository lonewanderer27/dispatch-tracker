import type { Locator, Page } from '@playwright/test'

// Helpers that make a run look like a person: a visible cursor, a pause to read, typing one key at
// a time, and a mouse that glides to the target before it clicks.

export const pause = (page: Page, ms = 900) => page.waitForTimeout(ms)

// Draws a red dot that follows the mouse, so the video shows where the "hand" is.
export async function showCursor(page: Page) {
  await page.addInitScript(() => {
    window.addEventListener('DOMContentLoaded', () => {
      const dot = document.createElement('div')
      dot.style.cssText =
        'position:fixed;z-index:2147483647;width:18px;height:18px;margin:-9px 0 0 -9px;' +
        'border-radius:50%;background:rgba(182,31,71,.65);border:2px solid #fff;' +
        'pointer-events:none;transition:transform .05s;left:0;top:0'
      document.body.appendChild(dot)
      document.addEventListener(
        'mousemove',
        (e) => {
          dot.style.left = `${String(e.clientX)}px`
          dot.style.top = `${String(e.clientY)}px`
        },
        true,
      )
    })
  })
}

export async function glideTo(page: Page, target: Locator) {
  await target.scrollIntoViewIfNeeded()
  const box = await target.boundingBox()
  if (!box) return
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 25 })
  await pause(page, 250)
}

export async function humanClick(page: Page, target: Locator) {
  await glideTo(page, target)
  await target.click()
  await pause(page, 500)
}

export async function humanType(page: Page, target: Locator, text: string) {
  await glideTo(page, target)
  await target.click()
  await target.pressSequentially(text, { delay: 80 })
  await pause(page, 500)
}

// Opens an Ant Design select and picks the option whose text matches.
export async function pickOption(page: Page, select: Locator, optionText: string | RegExp) {
  await humanClick(page, select)
  const option = page
    .locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')
    .filter({ hasText: optionText })
    .first()
  await humanClick(page, option)
}

// Same, for the n-th option (0-based), when the exact names are not known.
export async function pickNthOption(page: Page, select: Locator, n: number) {
  await humanClick(page, select)
  const option = page
    .locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')
    .nth(n)
  await humanClick(page, option)
}

export function field(page: Page, label: string) {
  return page.locator('.ant-form-item', { has: page.getByLabel(label, { exact: true }) })
}
