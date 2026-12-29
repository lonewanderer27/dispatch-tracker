export const DASHBOARD_STALE_TIME_MS = 60_000

export const dashboardKeys = {
  all: ['dashboard'] as const,
  kpis: (dateFrom: string, dateTo: string, timeZone: string) =>
    ['dashboard', 'kpis', dateFrom, dateTo, timeZone] as const,
  worklists: (timeZone: string, limit: number) =>
    ['dashboard', 'worklists', timeZone, limit] as const,
  chart: (name: string, ...args: readonly (string | number | undefined)[]) =>
    ['dashboard', 'chart', name, ...args] as const,
}
