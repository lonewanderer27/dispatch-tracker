import type { CompanyListRow } from '@/types/db'

/** A company with the companies that work for it. `children` is left out when there are none. */
export type CompanyNode = CompanyListRow & { children?: CompanyNode[] }

/**
 * Nests each subcontractor under the company it works for. Keeps the input order at every level.
 * A company whose parent is not in `companies` stays at the top level.
 */
export function buildCompanyTree(companies: readonly CompanyListRow[]): CompanyNode[] {
  const nodes = new Map<string, CompanyNode>(
    companies.map((company) => [company.id, { ...company }]),
  )
  const roots: CompanyNode[] = []
  for (const node of nodes.values()) {
    const parent = node.works_for_company_id ? nodes.get(node.works_for_company_id) : undefined
    if (parent) {
      parent.children ??= []
      parent.children.push(node)
    } else {
      roots.push(node)
    }
  }
  return roots
}

/** The id of every company that has subcontractors, at any depth. */
export function parentIds(nodes: CompanyNode[]): string[] {
  return nodes.flatMap((node) => (node.children ? [node.id, ...parentIds(node.children)] : []))
}
