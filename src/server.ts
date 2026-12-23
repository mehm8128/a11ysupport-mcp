import { McpServer, type CallToolResult } from '@modelcontextprotocol/server'
import { toStandardJsonSchema } from '@valibot/to-json-schema'
import * as v from 'valibot'
import packageJson from '../package.json' with { type: 'json' }
import { createDataSource, NotFoundError, type DataSource } from './data-source.ts'
import {
  formatAtList,
  formatFeatureSupport,
  formatSearchResults,
  formatSupportDetails
} from './format.ts'
import {
  formatSuggestions,
  parseQualifiedId,
  resolveBareId,
  searchFeatures,
  UserInputError
} from './search.ts'
import {
  buildSupportMatrix,
  orderedAtIds,
  resolveAt,
  resolveAtFilter,
  resolveBrowser
} from './support.ts'
import type { FeatureDetail } from './types.ts'

const INSTRUCTIONS = `Provides assistive technology (screen reader, voice control, keyboard) support data for HTML elements/attributes, ARIA roles/attributes, CSS and SVG features, based on test results published on a11ysupport.io.
Typical flow: search_features to find a feature ID -> get_feature_support for the support matrix per AT and browser -> get_support_details for the actual AT output and notes behind a result.
The data is community-contributed and some results are old, so mention tested dates/versions when they matter.`

const READ_ONLY = { readOnlyHint: true, openWorldHint: true, idempotentHint: true } as const

const featureIdSchema = v.pipe(
  v.string(),
  v.minLength(1),
  v.description(
    'Feature ID from search_features, e.g. "html/button_element" or "aria/aria-label_attribute". A bare ID like "button_element" or an a11ysupport.io feature URL also works.'
  )
)

const runTool = async (handler: () => Promise<string>): Promise<CallToolResult> => {
  try {
    return { content: [{ type: 'text', text: await handler() }] }
  } catch (error) {
    const message =
      error instanceof UserInputError
        ? error.message
        : `Failed to load data from a11ysupport.io: ${error instanceof Error ? error.message : String(error)}`
    return { content: [{ type: 'text', text: message }], isError: true }
  }
}

const loadFeature = async (
  dataSource: DataSource,
  input: string
): Promise<{ feature: FeatureDetail; featureUrl: string }> => {
  const ref = parseQualifiedId(input) ?? resolveBareId(await dataSource.getFeatureIndex(), input)
  try {
    const feature = await dataSource.getFeature(ref.techId, ref.featureId)
    return { feature, featureUrl: dataSource.featureUrl(ref.techId, ref.featureId) }
  } catch (error) {
    if (error instanceof NotFoundError) {
      const suggestions = formatSuggestions(await dataSource.getFeatureIndex(), ref.featureId)
      throw new UserInputError(`Unknown feature "${input.trim()}". ${suggestions}`)
    }
    throw error
  }
}

export const createServer = (dataSource: DataSource = createDataSource()): McpServer => {
  const server = new McpServer(
    { name: 'a11ysupport', version: packageJson.version },
    { instructions: INSTRUCTIONS }
  )

  server.registerTool(
    'search_features',
    {
      title: 'Search a11ysupport.io features',
      description:
        'Search HTML elements/attributes, ARIA roles/attributes, CSS and SVG features tested on a11ysupport.io. Returns feature IDs with a one-line core support summary for screen readers, voice control and keyboard.',
      inputSchema: toStandardJsonSchema(
        v.object({
          query: v.optional(
            v.pipe(
              v.string(),
              v.description(
                'Element, attribute, role or keyword, e.g. "button", "aria-label", "<input type=checkbox>", "dialog role". Omit to list every feature.'
              )
            )
          ),
          tech: v.optional(
            v.pipe(
              v.string(),
              v.description('Restrict to one technology: "html", "aria", "css" or "svg".')
            )
          ),
          limit: v.optional(
            v.pipe(
              v.number(),
              v.integer(),
              v.minValue(1),
              v.maxValue(200),
              v.description('Maximum number of results. Defaults to 20.')
            )
          )
        })
      ),
      annotations: READ_ONLY
    },
    ({ query, tech, limit }) =>
      runTool(async () => {
        const hits = searchFeatures(await dataSource.getFeatureIndex(), query, tech)
        return formatSearchResults(hits, { query, tech, limit: limit ?? 20 })
      })
  )

  server.registerTool(
    'get_feature_support',
    {
      title: 'Get assistive technology support for a feature',
      description:
        'Get the support matrix of one feature: every assertion (e.g. "convey its name", "convey its role") per assistive technology and browser, with an overall summary, last tested date/version, spec references and related bug reports.',
      inputSchema: toStandardJsonSchema(
        v.object({
          id: featureIdSchema,
          at: v.optional(
            v.pipe(
              v.array(v.string()),
              v.description(
                'Only include these assistive technologies: AT IDs or names (e.g. "nvda", "jaws", "vo_ios", "talkback", "pc_talker") or AT types ("sr" = screen readers, "vc" = voice control, "kb" = keyboard). Defaults to every AT type the feature applies to.'
              )
            )
          )
        })
      ),
      annotations: READ_ONLY
    },
    ({ id, at }) =>
      runTool(async () => {
        const [{ feature, featureUrl }, atBrowsers] = await Promise.all([
          loadFeature(dataSource, id),
          dataSource.getAtBrowsers()
        ])
        const selected = at && at.length > 0 ? resolveAtFilter(atBrowsers, at) : undefined
        const supportedTypes = feature.supports_at ?? []
        const atIds = orderedAtIds(atBrowsers).filter((atId) =>
          selected
            ? selected.has(atId)
            : supportedTypes.length === 0 || supportedTypes.includes(atBrowsers.at[atId]!.type)
        )
        const rows = buildSupportMatrix(feature, atBrowsers, atIds)
        const atsWithoutResults = selected
          ? atIds
              .filter((atId) => !rows.some((row) => row.at.id === atId))
              .map((atId) => atBrowsers.at[atId]!)
          : []
        return formatFeatureSupport({ feature, atBrowsers, rows, featureUrl, atsWithoutResults })
      })
  )

  server.registerTool(
    'get_support_details',
    {
      title: 'Get detailed test results for a feature and AT',
      description:
        'Get the raw test results behind a support value for one assistive technology: per test and browser, the commands used, the actual AT output (e.g. what the screen reader announced), pass/fail, notes, and the AT/browser/OS versions and dates tested.',
      inputSchema: toStandardJsonSchema(
        v.object({
          id: featureIdSchema,
          at: v.pipe(
            v.string(),
            v.minLength(1),
            v.description(
              'One assistive technology ID or name, e.g. "nvda", "jaws", "vo_macos", "vo_ios", "talkback", "pc_talker". See list_assistive_technologies.'
            )
          ),
          browser: v.optional(
            v.pipe(
              v.string(),
              v.description(
                'Browser ID or name, e.g. "chrome", "firefox", "safari", "ios_saf". Defaults to every browser tested with the AT.'
              )
            )
          ),
          assertion: v.optional(
            v.pipe(
              v.string(),
              v.description(
                'Only include this assertion ID from get_feature_support, e.g. "convey_name".'
              )
            )
          )
        })
      ),
      annotations: READ_ONLY
    },
    ({ id, at, browser, assertion }) =>
      runTool(async () => {
        const [{ feature, featureUrl }, atBrowsers] = await Promise.all([
          loadFeature(dataSource, id),
          dataSource.getAtBrowsers()
        ])
        const atInfo = resolveAt(atBrowsers, at)
        const browserIds = browser
          ? [resolveBrowser(atBrowsers, atInfo, browser)]
          : [...new Set([...atInfo.core_browsers, ...atInfo.extended_browsers])]
        if (assertion && !feature.assertions.some((candidate) => candidate.id === assertion)) {
          throw new UserInputError(
            `Unknown assertion "${assertion}" for ${feature.id}. Valid assertions: ${feature.assertions.map((candidate) => `\`${candidate.id}\``).join(', ')}.`
          )
        }
        return formatSupportDetails({
          feature,
          atBrowsers,
          at: atInfo,
          browserIds,
          assertionId: assertion,
          featureUrl,
          dataSource
        })
      })
  )

  server.registerTool(
    'list_assistive_technologies',
    {
      title: 'List assistive technologies and browsers',
      description:
        'List the assistive technologies (screen readers, voice control, keyboard) and browsers tested on a11ysupport.io, with the IDs accepted by the other tools.',
      annotations: READ_ONLY
    },
    () => runTool(async () => formatAtList(await dataSource.getAtBrowsers()))
  )

  return server
}
