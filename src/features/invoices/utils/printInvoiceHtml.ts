/**
 * Opens the browser's print dialog for an invoice page (render-invoice HTML), so the user can print
 * it or pick "Save as PDF". The page goes into a hidden iframe that is sandboxed without
 * `allow-scripts`, so nothing in it runs. It needs `allow-same-origin` as well: without it the
 * frame is cross-origin and the browser refuses `contentWindow.print()` (SecurityError).
 * While the dialog is open the app's title is the invoice's own `<title>` (its number), which
 * browsers use as the PDF file name. Resolves once `print()` returns; a cancelled dialog cannot
 * be told apart from a printed one. The frame is removed after printing.
 */
export function printInvoiceHtml(html: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const frame = document.createElement('iframe')
    frame.setAttribute('sandbox', 'allow-modals allow-same-origin')
    frame.setAttribute('aria-hidden', 'true')
    frame.tabIndex = -1
    frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'
    frame.addEventListener(
      'load',
      () => {
        const view = frame.contentWindow
        if (!view) {
          frame.remove()
          reject(new Error('The invoice could not be opened for printing'))
          return
        }
        const appTitle = document.title
        const invoiceTitle = frame.contentDocument?.title.trim() ?? ''
        if (invoiceTitle !== '') document.title = invoiceTitle
        view.addEventListener(
          'afterprint',
          () => {
            frame.remove()
          },
          { once: true },
        )
        try {
          view.print()
          resolve()
        } catch (error) {
          frame.remove()
          reject(error instanceof Error ? error : new Error('The invoice could not be printed'))
        } finally {
          document.title = appTitle
        }
      },
      { once: true },
    )
    frame.srcdoc = html
    document.body.appendChild(frame)
  })
}
