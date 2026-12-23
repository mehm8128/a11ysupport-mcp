import { describe, expect, it } from 'vitest'
import {
  buildSupportMatrix,
  describeCell,
  describeSupport,
  mustSupportCell,
  orderedAtIds,
  resolveAtFilter
} from '../src/support.ts'
import type { SupportValue } from '../src/types.ts'
import { atBrowsers, buttonFeature } from './fixtures.ts'

describe('describeSupport', () => {
  it.each<[SupportValue[], string]>([
    [[], 'unknown'],
    [['na', 'na'], 'n/a'],
    [['y', 'y', 'na'], 'yes'],
    [['n', 'n'], 'no'],
    [['p'], 'partial'],
    [['u', 'u'], 'unknown'],
    [['y', 'u', 'u'], 'yes (2 unknown)'],
    [['n', 'u'], 'no (1 unknown)'],
    [['y', 'p', 'n', 'n', 'u'], 'partial (1 yes, 1 partial, 2 no, 1 unknown)']
  ])('%j -> %s', (values, expected) => {
    expect(describeSupport(values)).toBe(expected)
  })
})

describe('buildSupportMatrix', () => {
  const rows = buildSupportMatrix(buttonFeature, atBrowsers, orderedAtIds(atBrowsers))
  const row = (at: string, browser: string) =>
    rows.find((r) => r.at.id === at && r.browserId === browser)

  it('keeps core rows and only extended rows with known results', () => {
    expect(rows.map((r) => `${r.at.id}/${r.browserId}${r.isCore ? '' : ' (extended)'}`)).toEqual([
      'nvda/chrome',
      'nvda/firefox',
      'vo_ios/ios_saf',
      'dragon_win/chrome',
      'and_kb/and_chr',
      'pc_talker/chrome (extended)'
    ])
  })

  it('aggregates results per assertion, ignoring drafts and other features', () => {
    expect(row('nvda', 'chrome')?.cells.get('convey_name')?.values).toEqual(['y'])
    expect(row('nvda', 'firefox')?.cells.get('convey_name')?.values).toEqual(['n'])
    expect(describeCell(row('vo_ios', 'ios_saf')?.cells.get('convey_name'))).toBe('partial †')
  })

  it('tracks the latest tested version', () => {
    expect(row('nvda', 'chrome')?.latestTested?.date).toBe('2025-01-01')
    expect(row('pc_talker', 'chrome')?.latestTested?.at_version).toBe('2610')
  })

  it('combines only MUST assertions for the overall value', () => {
    const pcTalker = row('pc_talker', 'chrome')
    expect(pcTalker && describeCell(mustSupportCell(pcTalker, buttonFeature.assertions))).toBe(
      'yes'
    )
  })
})

describe('resolveAtFilter', () => {
  it('expands AT types and accepts names case-insensitively', () => {
    expect([...resolveAtFilter(atBrowsers, ['vc', 'voiceover (ios)'])]).toEqual([
      'dragon_win',
      'dragon_mac',
      'vo_ios'
    ])
  })

  it('rejects unknown ATs with the valid IDs', () => {
    expect(() => resolveAtFilter(atBrowsers, ['foo'])).toThrow(
      /Unknown assistive technology "foo".*`nvda`/
    )
  })
})
