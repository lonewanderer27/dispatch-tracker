import { afterEach, describe, expect, it, vi } from 'vitest'
import { printInvoiceHtml } from '@/features/invoices/utils/printInvoiceHtml'

/**
 * jsdom loads an iframe as soon as it is added and has no print dialog, so the frame's window and
 * document are replaced by stand-ins: `print` is the given function, the title the invoice number.
 */
function stubFrame(print: () => void) {
  const view = Object.assign(new EventTarget(), { print })
  vi.spyOn(HTMLIFrameElement.prototype, 'contentWindow', 'get').mockReturnValue(
    view as unknown as Window,
  )
  vi.spyOn(HTMLIFrameElement.prototype, 'contentDocument', 'get').mockReturnValue({
    title: 'TT-20261209-01',
  } as Document)
  return view
}

afterEach(() => {
  vi.restoreAllMocks()
  document.body.innerHTML = ''
  document.title = ''
})

describe('printInvoiceHtml', () => {
  it('prints the page in a hidden frame sandboxed without scripts, named after the invoice', async () => {
    document.title = 'Invoices | Dispatch'
    let titleWhilePrinting = ''
    const print = vi.fn(() => {
      titleWhilePrinting = document.title
    })
    const view = stubFrame(print)
    await printInvoiceHtml('<title>TT-20261209-01</title><p>Invoice</p>')
    const frame = document.querySelector('iframe')
    expect(frame?.getAttribute('sandbox')).toBe('allow-modals allow-same-origin')
    expect(frame?.srcdoc).toBe('<title>TT-20261209-01</title><p>Invoice</p>')
    expect(print).toHaveBeenCalledTimes(1)
    expect(titleWhilePrinting).toBe('TT-20261209-01')
    expect(document.title).toBe('Invoices | Dispatch')
    view.dispatchEvent(new Event('afterprint'))
    expect(document.querySelector('iframe')).toBeNull()
  })

  it('removes the frame and rejects when the browser refuses to print', async () => {
    stubFrame(() => {
      throw new Error('Printing is blocked')
    })
    await expect(printInvoiceHtml('<p>Invoice</p>')).rejects.toThrow('Printing is blocked')
    expect(document.querySelector('iframe')).toBeNull()
  })
})
