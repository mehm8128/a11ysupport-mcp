import { UserInputError } from './search.ts'
import type {
  AtBrowsers,
  AtInfo,
  AtType,
  FeatureAssertion,
  FeatureDetail,
  Strength,
  SupportStringLike,
  SupportValue,
  TestCase,
  TestedVersion
} from './types.ts'

export const AT_TYPE_LABELS: Record<AtType, string> = {
  sr: 'screen reader',
  vc: 'voice control',
  kb: 'keyboard'
}

export const supportStringText = (value: SupportStringLike | undefined): string => {
  if (value === undefined) return 'unknown'
  const text = typeof value === 'string' ? value : value.string
  return text === 'not applicable' ? 'n/a' : text
}

/**
 * Collapses the raw results of one or more tests into a short label.
 * "u" means the combination has not been tested; "na" results are ignored.
 */
export const describeSupport = (values: readonly SupportValue[]): string => {
  if (values.length === 0) return 'unknown'
  const relevant = values.filter((value) => value !== 'na')
  if (relevant.length === 0) return 'n/a'

  const count = (kind: SupportValue) => relevant.filter((value) => value === kind).length
  const yes = count('y')
  const partial = count('p')
  const no = count('n')
  const unknown = count('u')
  const total = relevant.length

  if (yes === total) return 'yes'
  if (no === total) return 'no'
  if (partial === total) return 'partial'
  if (unknown === total) return 'unknown'
  if (yes + unknown === total) return `yes (${unknown} unknown)`
  if (no + unknown === total) return `no (${unknown} unknown)`

  const breakdown = [
    [yes, 'yes'],
    [partial, 'partial'],
    [no, 'no'],
    [unknown, 'unknown']
  ] as const
  return `partial (${breakdown
    .filter(([n]) => n > 0)
    .map(([n, label]) => `${n} ${label}`)
    .join(', ')})`
}

export const isMustStrength = (strength: Strength | undefined): boolean =>
  strength === 'MUST' || strength === 'MUST NOT'

export const isTestPublished = (test: TestCase): boolean => test.status !== 'DRAFT'

export const browserTitle = (atBrowsers: AtBrowsers, browserId: string): string =>
  atBrowsers.browsers[browserId]?.title ?? browserId

/** Core ATs first, then extended ATs, then anything else in the AT list. */
export const orderedAtIds = (atBrowsers: AtBrowsers): string[] => {
  const ids = [...atBrowsers.core_at, ...atBrowsers.extended_at, ...Object.keys(atBrowsers.at)]
  return [...new Set(ids)].filter((id) => atBrowsers.at[id] !== undefined)
}

export const isCoreAt = (atBrowsers: AtBrowsers, atId: string): boolean =>
  atBrowsers.core_at.includes(atId)

const matchesAt = (at: AtInfo, input: string): boolean => {
  const value = input.trim().toLowerCase()
  return [at.id, at.title, at.short_title].some((candidate) => candidate?.toLowerCase() === value)
}

const validAtList = (atBrowsers: AtBrowsers): string =>
  orderedAtIds(atBrowsers)
    .map((id) => `\`${id}\``)
    .join(', ')

/** Resolves one AT by ID, title or short title. */
export const resolveAt = (atBrowsers: AtBrowsers, input: string): AtInfo => {
  const at = Object.values(atBrowsers.at).find((candidate) => matchesAt(candidate, input))
  if (!at) {
    throw new UserInputError(
      `Unknown assistive technology "${input}". Valid IDs: ${validAtList(atBrowsers)}.`
    )
  }
  return at
}

/** Resolves a list of AT IDs/titles and AT types ("sr", "vc", "kb") to AT IDs in display order. */
export const resolveAtFilter = (atBrowsers: AtBrowsers, inputs: readonly string[]): Set<string> => {
  const selected = new Set<string>()
  for (const input of inputs) {
    const type = input.trim().toLowerCase()
    if (atBrowsers.types.includes(type as AtType)) {
      for (const at of Object.values(atBrowsers.at)) {
        if (at.type === type) selected.add(at.id)
      }
      continue
    }
    selected.add(resolveAt(atBrowsers, input).id)
  }
  return selected
}

/** Resolves a browser by ID or title among the browsers tested with the given AT. */
export const resolveBrowser = (atBrowsers: AtBrowsers, at: AtInfo, input: string): string => {
  const browsers = [...at.core_browsers, ...at.extended_browsers]
  const value = input.trim().toLowerCase()
  const match =
    browsers.find((id) => id === value) ??
    browsers.find((id) => browserTitle(atBrowsers, id).toLowerCase() === value)
  if (!match) {
    throw new UserInputError(
      `${at.title} is not tested with "${input}". Valid browsers: ${browsers.map((id) => `\`${id}\``).join(', ')}.`
    )
  }
  return match
}

export interface SupportCell {
  values: SupportValue[]
  behindSettings: boolean
}

export interface MatrixRow {
  at: AtInfo
  browserId: string
  isCore: boolean
  cells: Map<string, SupportCell>
  latestTested?: TestedVersion
}

const newerVersion = (a: TestedVersion | undefined, b: TestedVersion | undefined) =>
  (b?.date ?? '') > (a?.date ?? '') ? b : a

/**
 * Builds a row per AT/browser pair with one cell per feature assertion.
 * Precomputed summaries on a11ysupport.io only cover core ATs and core browsers,
 * so this aggregates the raw test results to also cover extended ones such as PC-Talker.
 */
export const buildSupportMatrix = (
  feature: FeatureDetail,
  atBrowsers: AtBrowsers,
  atIds: readonly string[]
): MatrixRow[] => {
  const tests = feature.tests.filter(isTestPublished)
  const rows: MatrixRow[] = []

  for (const atId of atIds) {
    const at = atBrowsers.at[atId]
    if (!at) continue
    const browsers = [...new Set([...at.core_browsers, ...at.extended_browsers])]

    for (const browserId of browsers) {
      const cells = new Map<string, SupportCell>(
        feature.assertions.map((assertion) => [assertion.id, { values: [], behindSettings: false }])
      )
      let latestTested: TestedVersion | undefined

      for (const test of tests) {
        latestTested = newerVersion(latestTested, test.versions?.[atId]?.browsers[browserId])
        for (const testAssertion of test.assertions) {
          if (testAssertion.feature_id !== feature.id) continue
          const cell = cells.get(testAssertion.feature_assertion_id)
          const result = testAssertion.results[atId]?.browsers[browserId]
          if (!cell || !result) continue
          cell.values.push(result.support)
          if (result.some_support_behind_settings) cell.behindSettings = true
        }
      }

      const isCore = isCoreAt(atBrowsers, atId) && at.core_browsers.includes(browserId)
      const hasKnownResult = [...cells.values()].some((cell) =>
        cell.values.some((value) => value === 'y' || value === 'n' || value === 'p')
      )
      if (!isCore && !hasKnownResult) continue

      rows.push({ at, browserId, isCore, cells, ...(latestTested ? { latestTested } : {}) })
    }
  }

  return rows
}

/** Combines the cells of MUST / MUST NOT assertions, mirroring a11ysupport.io's core support summary. */
export const mustSupportCell = (
  row: MatrixRow,
  assertions: readonly FeatureAssertion[]
): SupportCell | undefined => {
  const mustCells = assertions
    .filter((assertion) => isMustStrength(assertion.strength[row.at.type]))
    .map((assertion) => row.cells.get(assertion.id))
    .filter((cell) => cell !== undefined)
  if (mustCells.length === 0) return undefined
  return {
    values: mustCells.flatMap((cell) => cell.values),
    behindSettings: mustCells.some((cell) => cell.behindSettings)
  }
}

export const describeCell = (cell: SupportCell | undefined): string =>
  cell ? `${describeSupport(cell.values)}${cell.behindSettings ? ' †' : ''}` : 'n/a'
