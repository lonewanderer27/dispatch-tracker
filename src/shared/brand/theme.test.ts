import { theme } from 'antd'
import { describe, expect, it } from 'vitest'
import { brandTheme, brandThemeFor, darkBrandTheme } from '@/shared/brand/theme'

function luminance(hex: string): number {
  const channel = (offset: number) => {
    const value = parseInt(hex.slice(offset, offset + 2), 16) / 255
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5)
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05)
}

describe('brandTheme', () => {
  it('uses berry-600 as the accent and berry-800 for hover and pressed', () => {
    expect(brandTheme.token?.colorPrimary).toBe('#b61f47')
    expect(brandTheme.token?.colorPrimaryHover).toBe('#79112d')
    expect(brandTheme.token?.colorPrimaryActive).toBe('#79112d')
  })

  it('sizes the sidebar menu compact: 32px rows and a 64px collapsed sider', () => {
    expect(brandTheme.components?.Menu).toEqual({
      itemHeight: 32,
      itemMarginBlock: 2,
      collapsedWidth: 64,
    })
  })

  it('uses the Design System status colours', () => {
    expect(brandTheme.token?.colorSuccess).toBe('#0b6b7a')
    expect(brandTheme.token?.colorWarning).toBe('#8a5a00')
    expect(brandTheme.token?.colorError).toBe('#b3260b')
  })
})

describe('darkBrandTheme', () => {
  it('runs the brand theme through the dark algorithm and keeps the accent', () => {
    expect(darkBrandTheme.algorithm).toBe(theme.darkAlgorithm)
    expect(darkBrandTheme.token?.colorPrimary).toBe('#b61f47')
    expect(darkBrandTheme.components).toBe(brandTheme.components)
  })

  it('leaves out the fixed light-theme text, background and hover colours', () => {
    expect(darkBrandTheme.token?.colorText).toBeUndefined()
    expect(darkBrandTheme.token?.colorTextSecondary).toBeUndefined()
    expect(darkBrandTheme.token?.colorBgLayout).toBeUndefined()
    expect(darkBrandTheme.token?.colorPrimaryHover).toBeUndefined()
    expect(darkBrandTheme.token?.colorPrimaryActive).toBeUndefined()
  })

  it('has link and status colours with WCAG AA contrast (4.5) on the dark surfaces', () => {
    const tokens = theme.getDesignToken(darkBrandTheme)
    const surfaces = [tokens.colorBgContainer, tokens.colorBgElevated]
    const colours = [
      tokens.colorLink,
      tokens.colorLinkHover,
      tokens.colorLinkActive,
      tokens.colorSuccess,
      tokens.colorWarning,
      tokens.colorError,
    ]
    for (const colour of colours) {
      for (const surface of surfaces) {
        expect(contrast(colour, surface)).toBeGreaterThanOrEqual(4.5)
      }
    }
  })
})

describe('brandThemeFor', () => {
  it('picks the theme for the mode', () => {
    expect(brandThemeFor('light')).toBe(brandTheme)
    expect(brandThemeFor('dark')).toBe(darkBrandTheme)
  })
})
