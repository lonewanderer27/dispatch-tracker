function niceCeil(value: number): number {
  if (value <= 0) return 1
  const exp = Math.floor(Math.log10(value))
  const mag = 10 ** exp
  const norm = value / mag
  let step: number
  if (norm <= 1.5) step = 0.2 * mag
  else if (norm <= 3) step = 0.5 * mag
  else if (norm <= 6) step = 1 * mag
  else step = 2 * mag
  return Math.ceil(value / step) * step
}

/**
 * Computes an upper y-axis bound strictly above maxValue so no bar, area, or line touches
 * the top edge of the plot area.
 */
export function computeAxisTop(
  maxValue: number,
  options?: { integer?: boolean; minTop?: number },
): number {
  const integer = options?.integer ?? false
  const minTop = options?.minTop ?? (integer ? 2 : 10)
  if (!Number.isFinite(maxValue) || maxValue <= 0) return minTop

  if (integer) {
    const padded = Math.max(Math.ceil(maxValue) + 1, Math.ceil(maxValue * 1.25))
    if (padded <= 5) return Math.max(minTop, padded)
    if (padded <= 10) return Math.max(minTop, Math.ceil(padded / 2) * 2)
    if (padded <= 50) return Math.max(minTop, Math.ceil(padded / 5) * 5)
    return Math.max(minTop, niceCeil(padded))
  }

  return Math.max(minTop, niceCeil(maxValue * 1.18))
}

/** Builds clean whole-number ticks from 0 to top so count axes never display fractional labels. */
export function integerTicks(top: number): number[] {
  const max = Math.max(2, Math.ceil(top))
  const step = max <= 5 ? 1 : max <= 10 ? 2 : Math.ceil(max / 5)
  const ticks: number[] = []
  for (let v = 0; v <= max; v += step) {
    ticks.push(v)
  }
  if (ticks[ticks.length - 1] !== max) {
    ticks.push(max)
  }
  return ticks
}

/** G2 v5 linear y-scale config for integer counts with top headroom and whole-number ticks. */
export function integerYScale(maxValue: number, minTop = 2) {
  const top = computeAxisTop(maxValue, { integer: true, minTop })
  const ticks = integerTicks(top)
  return {
    domain: [0, top] as [number, number],
    nice: false,
    tickMethod: () => ticks,
  }
}

/** G2 v5 linear y-scale config for amounts, hours, days, or percentages with top headroom. */
export function numericYScale(maxValue: number, minTop = 10) {
  const top = computeAxisTop(maxValue, { integer: false, minTop })
  return {
    domain: [0, top] as [number, number],
    nice: false,
  }
}
