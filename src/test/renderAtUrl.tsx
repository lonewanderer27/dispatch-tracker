// Renders a page at a URL, as the browser does. renderTwiceAtUrl renders twice, as a reload does.
import { render, type RenderResult } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router'

export function renderAtUrl(ui: ReactElement, url: string): RenderResult {
  return render(<MemoryRouter initialEntries={[url]}>{ui}</MemoryRouter>)
}

/** Renders at `url`, unmounts, and renders again at the same `url`. Returns the page text of each. */
export function renderTwiceAtUrl(ui: ReactElement, url: string) {
  const first = renderAtUrl(ui, url)
  const firstText = document.body.textContent
  first.unmount()
  renderAtUrl(ui, url)
  return { first: firstText, second: document.body.textContent }
}
