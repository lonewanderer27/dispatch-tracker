import { expect, test } from '@playwright/test'
import { AUTH } from './constants'

// Real-browser check: the collapsed sidebar is sized by CSS (src/index.css), and its menu links must
// still navigate. A jsdom unit test cannot see either.
test.use({ storageState: AUTH.user })

test('a collapsed sidebar is 64px wide and its items still navigate', async ({ page }) => {
  await page.goto('/cleaning-jobs')
  await page.locator('.ant-layout-sider-trigger').click()

  const sider = page.locator('.ant-layout-sider')
  await expect(sider).toHaveClass(/ant-layout-sider-collapsed/)
  await expect(async () => {
    expect((await sider.boundingBox())?.width).toBe(64)
  }).toPass()

  // The first menu item is a 48px square, and its icon is centred in it.
  const item = page.locator('.ant-layout-sider .ant-menu-item').first()
  const itemBox = await item.boundingBox()
  const iconBox = await item.locator('.anticon').boundingBox()
  expect(itemBox?.width).toBe(48)
  expect(itemBox?.height).toBe(48)
  if (!itemBox || !iconBox) throw new Error('menu item or icon has no box')
  const offset = iconBox.x + iconBox.width / 2 - (itemBox.x + itemBox.width / 2)
  expect(Math.abs(offset)).toBeLessThan(1.5)

  await page.getByRole('link', { name: 'Companies', exact: true }).click()
  await expect(page).toHaveURL(/\/companies/)
})
