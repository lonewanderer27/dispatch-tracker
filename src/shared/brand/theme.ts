import { theme, type ThemeConfig } from 'antd'

// The Tidy Team brand as an Ant Design theme (light). Hex values are the Design System tokens:
// berry-600 / berry-800 (accent), cocoa-700 / cocoa-500 (text), page ground (near-white, not blush-100),
// and the success, warning and danger status colours. Keep them in step with tokens.css.
export const brandTheme: ThemeConfig = {
  algorithm: theme.defaultAlgorithm,
  token: {
    colorPrimary: '#b61f47',
    colorPrimaryHover: '#79112d',
    colorPrimaryActive: '#79112d',
    colorInfo: '#b61f47',
    colorLink: '#b61f47',
    colorLinkHover: '#79112d',
    colorLinkActive: '#79112d',
    colorSuccess: '#0b6b7a',
    colorWarning: '#8a5a00',
    colorError: '#b3260b',
    colorText: '#3e2318',
    colorTextSecondary: '#6b402f',
    colorBgLayout: '#f7f7f7',
    fontFamily: "'Figtree', system-ui, -apple-system, 'Segoe UI', sans-serif",
  },
  components: {
    // Expanded sidebar rows: antd defaults to 40px rows with 4px gaps. Collapsed items are sized
    // separately in src/index.css. collapsedWidth matches --sider-collapsed-width there.
    Menu: { itemHeight: 32, itemMarginBlock: 2, collapsedWidth: 64 },
  },
}

// The dark theme is the brand theme run through antd's darkAlgorithm. The accent (colorPrimary)
// is unchanged. The fixed text, layout-background and primary hover/active colours are left out so
// the algorithm supplies dark ones. The link and status seeds are lighter than the light theme's:
// the algorithm darkens its seeds, and the light-theme seeds came out below WCAG AA (4.5:1) on the
// dark surfaces. theme.test.ts checks the contrast.
export const darkBrandTheme: ThemeConfig = {
  algorithm: theme.darkAlgorithm,
  token: {
    colorPrimary: '#b61f47',
    colorInfo: '#b61f47',
    colorLink: '#f58aa3',
    colorLinkHover: '#f9a3b6',
    colorLinkActive: '#f58aa3',
    colorSuccess: '#3fb8c9',
    colorWarning: '#e0a43a',
    colorError: '#ff7a5c',
    fontFamily: "'Figtree', system-ui, -apple-system, 'Segoe UI', sans-serif",
  },
  components: brandTheme.components,
}

export function brandThemeFor(mode: 'light' | 'dark'): ThemeConfig {
  return mode === 'dark' ? darkBrandTheme : brandTheme
}
