// Every Refine list in a feature must keep its state in the URL. Refine does that only with
// `syncWithLocation: true` on its `useTable` call, so a list without it would lose its filters and
// search on reload. Fails when a feature list misses it (ADR 0014).
/// <reference types="node" />
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

// Vitest runs from the repo root (pnpm test:all), so the path is taken from the working directory.
const FEATURES = resolve(process.cwd(), 'src/features')

/** Every non-test .tsx file under `dir`, at any depth. */
function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return sourceFiles(path)
    const isComponent = entry.name.endsWith('.tsx') && !entry.name.endsWith('.test.tsx')
    return isComponent ? [path] : []
  })
}

describe('list URL state', () => {
  it('every feature file that calls useTable sets syncWithLocation: true', () => {
    const missing = sourceFiles(FEATURES)
      .filter((file) => {
        const source = readFileSync(file, 'utf8')
        return /useTable\s*[<(]/.test(source) && !/syncWithLocation:\s*true/.test(source)
      })
      .map((file) => relative(FEATURES, file))
    expect(missing).toEqual([])
  })
})
