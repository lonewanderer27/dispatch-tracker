import Mustache from 'npm:mustache@4.2.0'
import { buildView, hasUnescapedPlaceholder, type RenderInput } from './view.ts'

export class UnsafeTemplateError extends Error {}

// Fills the template with the invoice. {{name}} is HTML-escaped by Mustache; {{#lines}}...{{/lines}} repeats
// for each line; {{#notes}} and {{#voided}} show only when set. There is no paid section: a paid
// invoice prints the same as a sent one.
export function renderInvoice(template: string, input: RenderInput): string {
  if (hasUnescapedPlaceholder(template)) {
    throw new UnsafeTemplateError('The template uses {{{ }}} or {{& }}, which are not allowed')
  }
  return Mustache.render(template, buildView(input))
}
