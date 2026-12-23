import type { DataSource } from './data-source.ts'
import { qualifiedId, type SearchHit } from './search.ts'
import {
  AT_TYPE_LABELS,
  browserTitle,
  describeCell,
  describeSupport,
  isCoreAt,
  isTestPublished,
  mustSupportCell,
  orderedAtIds,
  supportStringText,
  type MatrixRow
} from './support.ts'
import type {
  AtBrowsers,
  AtInfo,
  AtType,
  CommandOutput,
  FeatureAssertion,
  FeatureDetail,
  FeatureIndexEntry,
  TestedVersion
} from './types.ts'

const DATA_NOTICE =
  'Data: a11ysupport.io (community-contributed test results, GPL-3.0). Results can be outdated; check the tested dates and versions.'

const cell = (value: string): string => value.replace(/\|/g, '\\|').replace(/\s*\n\s*/g, ' ')

const table = (headers: readonly string[], rows: readonly (readonly string[])[]): string =>
  [
    `| ${headers.map(cell).join(' | ')} |`,
    `| ${headers.map(() => '---').join(' | ')} |`,
    ...rows.map((row) => `| ${row.map(cell).join(' | ')} |`)
  ].join('\n')

const AT_TYPE_SHORT: Record<AtType, string> = { sr: 'SR', vc: 'VC', kb: 'KB' }

const supportSummary = (summary: FeatureIndexEntry['core_support_string']): string =>
  (Object.keys(AT_TYPE_SHORT) as AtType[])
    .map((type) => `${AT_TYPE_SHORT[type]}: ${supportStringText(summary?.[type])}`)
    .join(' · ')

export const formatSearchResults = (
  hits: readonly SearchHit[],
  options: { query?: string | undefined; tech?: string | undefined; limit: number }
): string => {
  const scope = [
    options.query ? `matching "${options.query}"` : undefined,
    options.tech ? `in ${options.tech}` : undefined
  ]
    .filter(Boolean)
    .join(' ')
  if (hits.length === 0) {
    return `No features found${scope ? ` ${scope}` : ''}. Try a shorter query, an element/attribute/role name such as "button" or "aria-label", or omit the tech filter.`
  }

  const shown = hits.slice(0, options.limit)
  const lines = shown.map(
    ({ entry }) =>
      `- \`${qualifiedId(entry)}\` — ${entry.title} (core support: ${supportSummary(entry.core_support_string)})`
  )
  return [
    `Found ${hits.length} feature(s)${scope ? ` ${scope}` : ''}${hits.length > shown.length ? `, showing ${shown.length}` : ''}.`,
    'SR = screen readers, VC = voice control, KB = keyboard. Use get_feature_support with an ID for the per-AT/browser breakdown.',
    '',
    ...lines
  ].join('\n')
}

const strengthText = (assertion: FeatureAssertion): string =>
  (Object.entries(assertion.strength) as [AtType, string][])
    .filter(([, strength]) => strength !== 'NA')
    .map(([type, strength]) => `${AT_TYPE_SHORT[type] ?? type}: ${strength}`)
    .join(', ') || 'n/a'

const testedText = (version: TestedVersion | undefined, at: AtInfo, browser: string): string => {
  if (!version?.date) return 'never'
  const parts = [
    version.at_version ? `${at.short_title ?? at.title} ${version.at_version}` : undefined,
    version.browser_version ? `${browser} ${version.browser_version}` : undefined
  ].filter(Boolean)
  return parts.length > 0 ? `${version.date} (${parts.join(', ')})` : version.date
}

export const formatFeatureSupport = (options: {
  feature: FeatureDetail
  atBrowsers: AtBrowsers
  rows: readonly MatrixRow[]
  featureUrl: string
  /** Requested ATs that have no recorded results for the feature. */
  atsWithoutResults?: readonly AtInfo[]
}): string => {
  const { feature, atBrowsers, rows, featureUrl, atsWithoutResults = [] } = options
  const withoutResultsNote =
    atsWithoutResults.length > 0
      ? `No recorded results on a11ysupport.io for: ${atsWithoutResults.map((at) => at.title).join(', ')}.`
      : undefined
  const sections: string[] = [`# ${feature.title} (\`${feature.id}\`)`, featureUrl]
  if (feature.description) sections.push(feature.description.trim())

  const types = atBrowsers.types
  sections.push(
    [
      '## Summary (core ATs and browsers)',
      table(
        ['AT type', 'Overall', 'MUST assertions', 'SHOULD assertions', 'MAY assertions'],
        types.map((type) => [
          AT_TYPE_LABELS[type] ?? type,
          supportStringText(feature.core_support_string?.[type]),
          supportStringText(feature.core_must_support_string?.[type]),
          supportStringText(feature.core_should_support_string?.[type]),
          supportStringText(feature.core_may_support_string?.[type])
        ])
      )
    ].join('\n\n')
  )

  sections.push(
    [
      '## Assertions',
      table(
        ['ID', 'Assertion', 'Strength', 'Rationale'],
        feature.assertions.map((assertion) => [
          `\`${assertion.id}\``,
          assertion.title,
          strengthText(assertion),
          assertion.rationale ?? ''
        ])
      )
    ].join('\n\n')
  )

  if (rows.length === 0) {
    sections.push(
      `## Support by AT and browser\n\n${withoutResultsNote ?? 'No matching assistive technologies for this feature.'}`
    )
  } else {
    sections.push(
      [
        '## Support by AT and browser',
        'Each cell aggregates every test result for that assertion: yes / partial / no / unknown (not tested) / n/a. "†" = some support only behind a non-default setting. "Overall" combines the MUST assertions. "extended" rows are outside the core AT/browser set of a11ysupport.io.',
        table(
          [
            'AT',
            'Browser',
            'Overall',
            ...feature.assertions.map((assertion) => assertion.id),
            'Last tested'
          ],
          rows.map((row) => {
            const browser = browserTitle(atBrowsers, row.browserId)
            return [
              `${row.at.title}${row.isCore ? '' : ' (extended)'}`,
              browser,
              describeCell(mustSupportCell(row, feature.assertions)),
              ...feature.assertions.map((assertion) => describeCell(row.cells.get(assertion.id))),
              testedText(row.latestTested, row.at, browser)
            ]
          })
        ),
        ...(withoutResultsNote ? [withoutResultsNote] : [])
      ].join('\n\n')
    )
  }

  const links = (title: string, items: FeatureDetail['references']) =>
    items && items.length > 0
      ? `## ${title}\n\n${items.map((item) => `- [${item.title}](${item.url})`).join('\n')}`
      : undefined
  for (const section of [
    links('References', feature.references),
    links('Related issues', feature.related_issues)
  ]) {
    if (section) sections.push(section)
  }

  sections.push(
    `For actual AT output, notes and tested versions per test, call get_support_details with id "${feature.id}" and an AT.`,
    DATA_NOTICE
  )
  return sections.join('\n\n')
}

const describeCommand = (output: CommandOutput, at: AtInfo): string => {
  if (output.title) return output.title
  const command = at.commands?.[output.command]
  const base = command ? `${command.name} (${command.command})` : output.command
  return output.css_target ? `${base} on \`${output.css_target}\`` : base
}

const describeOutput = (output: CommandOutput, at: AtInfo): string => {
  const notes = [output.commandNotes, output.resultNotes].filter(Boolean).join(' ')
  return `${describeCommand(output, at)} → ${output.output?.trim() || '(no output recorded)'} — ${output.result ?? 'unknown'}${notes ? ` (note: ${notes})` : ''}`
}

export const formatSupportDetails = (options: {
  feature: FeatureDetail
  atBrowsers: AtBrowsers
  at: AtInfo
  browserIds: readonly string[]
  assertionId?: string | undefined
  featureUrl: string
  dataSource: DataSource
}): string => {
  const { feature, atBrowsers, at, browserIds, assertionId, featureUrl, dataSource } = options
  const assertionsById = new Map(feature.assertions.map((assertion) => [assertion.id, assertion]))
  const sections: string[] = [
    `# ${feature.title} (\`${feature.id}\`) — ${at.title}`,
    [
      featureUrl,
      `${at.title}: ${AT_TYPE_LABELS[at.type] ?? at.type}${at.os ? ` on ${at.os}` : ''}, ${isCoreAt(atBrowsers, at.id) ? 'core' : 'extended'} AT. Core browsers: ${at.core_browsers.join(', ') || 'none'}; extended browsers: ${at.extended_browsers.join(', ') || 'none'}.`
    ].join('\n')
  ]

  let resultCount = 0
  for (const test of feature.tests.filter(isTestPublished)) {
    const testAssertions = test.assertions.filter(
      (testAssertion) =>
        testAssertion.feature_id === feature.id &&
        (assertionId === undefined || testAssertion.feature_assertion_id === assertionId)
    )
    const browserSections: string[] = []

    for (const browserId of browserIds) {
      const results = testAssertions.flatMap((testAssertion) => {
        const result = testAssertion.results[at.id]?.browsers[browserId]
        return result ? [{ testAssertion, result }] : []
      })
      const known = results.filter(({ result }) => result.support !== 'u')
      if (known.length === 0) continue
      resultCount += known.length

      const browser = browserTitle(atBrowsers, browserId)
      const version = test.versions?.[at.id]?.browsers[browserId]
      const lines = [
        `### ${at.title} + ${browser}: ${describeSupport(results.map(({ result }) => result.support))}`,
        version?.date
          ? `Tested ${version.date}: ${at.short_title ?? at.title} ${version.at_version ?? '?'}, ${browser} ${version.browser_version ?? '?'}${version.os_version ? `, ${version.os_version}` : ''}`
          : 'Tested date unknown'
      ]
      for (const { testAssertion, result } of known) {
        const assertion = assertionsById.get(testAssertion.feature_assertion_id)
        const appliedTo = testAssertion.applied_to_title
          ? ` (applied to: ${testAssertion.applied_to_title})`
          : ''
        lines.push(
          `- **${assertion?.title ?? testAssertion.feature_assertion_id}** (\`${testAssertion.feature_assertion_id}\`)${appliedTo}: ${describeSupport([result.support])}${result.some_support_behind_settings ? ' † (some support behind a non-default setting)' : ''}`
        )
        for (const output of result.output ?? []) {
          lines.push(`  - ${describeOutput(output, at)}`)
        }
        if (result.notes) lines.push(`  - Notes: ${result.notes.trim()}`)
      }
      const untested = [
        ...new Set(
          results
            .filter(({ result }) => result.support === 'u')
            .map(({ testAssertion }) => `\`${testAssertion.feature_assertion_id}\``)
        )
      ]
      if (untested.length > 0) lines.push(`- Not tested: ${untested.join(', ')}`)
      browserSections.push(lines.join('\n'))
    }

    if (browserSections.length === 0) continue
    const header = [`## Test: ${test.title}`, `Test page: ${dataSource.testUrl(test.id)}`]
    if (test.html_file) header.push(`Test HTML: ${dataSource.testHtmlUrl(test.html_file)}`)
    sections.push([header.join('\n'), ...browserSections].join('\n\n'))
  }

  if (resultCount === 0) {
    sections.push(
      `No recorded results for ${at.title} on this feature${assertionId ? ` (assertion \`${assertionId}\`)` : ''} with the selected browsers.`
    )
  }
  sections.push(DATA_NOTICE)
  return sections.join('\n\n')
}

export const formatAtList = (atBrowsers: AtBrowsers): string => {
  const atRows = orderedAtIds(atBrowsers)
    .map((id) => atBrowsers.at[id])
    .filter((at) => at !== undefined)
    .map((at) => [
      `\`${at.id}\``,
      at.title,
      AT_TYPE_LABELS[at.type] ?? at.type,
      at.os ?? '',
      at.core_browsers.join(', '),
      at.extended_browsers.join(', '),
      isCoreAt(atBrowsers, at.id) ? 'core' : 'extended'
    ])
  const browserRows = Object.entries(atBrowsers.browsers).map(([id, browser]) => [
    `\`${id}\``,
    browser.title
  ])

  return [
    '# Assistive technologies on a11ysupport.io',
    'Use the IDs with get_feature_support (`at`) and get_support_details (`at`, `browser`). get_feature_support also accepts AT types: `sr` (screen readers), `vc` (voice control), `kb` (keyboard).',
    table(['ID', 'Name', 'Type', 'OS', 'Core browsers', 'Extended browsers', 'Set'], atRows),
    '## Browsers',
    table(['ID', 'Name'], browserRows)
  ].join('\n\n')
}
