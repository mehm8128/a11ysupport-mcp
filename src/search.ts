import type { FeatureIndexEntry } from './types.ts'

export class UserInputError extends Error {
  override name = 'UserInputError'
}

export interface SearchHit {
  entry: FeatureIndexEntry
  score: number
}

const FEATURE_KIND_SUFFIX = /_(?:elements?|attribute|role)$/

const normalize = (value: string): string =>
  value
    .toLowerCase()
    .replace(/[<>"'`[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

const compact = (value: string): string => value.toLowerCase().replace(/[^a-z0-9]+/g, '')

export const qualifiedId = (entry: Pick<FeatureIndexEntry, 'id' | 'techId'>): string =>
  `${entry.techId}/${entry.id}`

/** e.g. "a(href)_element" -> "a(href)", "aria-label_attribute" -> "aria-label" */
const featureName = (id: string): string => id.replace(FEATURE_KIND_SUFFIX, '')

export const scoreFeature = (entry: FeatureIndexEntry, query: string): number => {
  const q = normalize(query)
  const qc = compact(q)
  if (!q) return 0

  const name = featureName(entry.id)
  const title = entry.title.toLowerCase()
  if (q === entry.id || q === qualifiedId(entry)) return 1000
  if (qc && qc === compact(name)) return 900
  if (q === title) return 800
  if (qc && qc === compact(title)) return 750

  const tokens = q.split(/[\s=(),/]+/).filter(Boolean)
  if (tokens.length === 0) return 0
  const haystack = normalize(
    [qualifiedId(entry), name, title, entry.keywords_string ?? ''].join(' ')
  )
  if (!tokens.every((token) => haystack.includes(token))) return 0

  let score = 100
  if (compact(name).startsWith(qc) || compact(title).startsWith(qc)) score += 100
  for (const token of tokens) {
    if (name.includes(token)) score += 20
    if (title.includes(token)) score += 10
  }
  return score
}

const TECH_ORDER = ['html', 'aria', 'css', 'svg']

const techRank = (techId: string): number => {
  const rank = TECH_ORDER.indexOf(techId)
  return rank === -1 ? TECH_ORDER.length : rank
}

const compareHits = (a: SearchHit, b: SearchHit): number =>
  b.score - a.score ||
  techRank(a.entry.techId) - techRank(b.entry.techId) ||
  a.entry.id.length - b.entry.id.length ||
  qualifiedId(a.entry).localeCompare(qualifiedId(b.entry))

export const searchFeatures = (
  index: readonly FeatureIndexEntry[],
  query: string | undefined,
  tech?: string
): SearchHit[] => {
  const candidates = tech ? index.filter((entry) => entry.techId === tech.toLowerCase()) : index
  if (!query?.trim()) {
    return candidates
      .map((entry) => ({ entry, score: 0 }))
      .toSorted((a, b) => qualifiedId(a.entry).localeCompare(qualifiedId(b.entry)))
  }
  return candidates
    .map((entry) => ({ entry, score: scoreFeature(entry, query) }))
    .filter((hit) => hit.score > 0)
    .toSorted(compareHits)
}

const FEATURE_URL_PREFIX = /^https?:\/\/[^/]+\/tech\//

/**
 * Splits user input into tech and feature IDs without consulting the index.
 * Accepts "html/button_element" or a feature page URL. Returns undefined for bare IDs.
 */
export const parseQualifiedId = (
  input: string
): { techId: string; featureId: string } | undefined => {
  const value = input
    .trim()
    .replace(FEATURE_URL_PREFIX, '')
    .replace(/^\/+|\/+$/g, '')
  const parts = value.split('/')
  if (parts.length !== 2 || !parts[0] || !parts[1]) return undefined
  return { techId: parts[0].toLowerCase(), featureId: parts[1] }
}

export const formatSuggestions = (index: readonly FeatureIndexEntry[], input: string): string => {
  const query = input.replace(FEATURE_URL_PREFIX, '').replace(/^[a-z]+\//, '')
  const hits = searchFeatures(index, query).slice(0, 5)
  if (hits.length === 0) {
    return 'Use search_features to find a valid feature ID.'
  }
  return `Did you mean: ${hits.map((hit) => `\`${qualifiedId(hit.entry)}\``).join(', ')}?`
}

/** Resolves a bare feature ID such as "button_element" to its qualified form. */
export const resolveBareId = (
  index: readonly FeatureIndexEntry[],
  input: string
): { techId: string; featureId: string } => {
  const id = input.trim()
  const matches = index.filter((entry) => entry.id === id)
  if (matches.length === 1 && matches[0]) {
    return { techId: matches[0].techId, featureId: matches[0].id }
  }
  if (matches.length > 1) {
    throw new UserInputError(
      `"${id}" is ambiguous. Use one of: ${matches.map((entry) => `\`${qualifiedId(entry)}\``).join(', ')}.`
    )
  }
  throw new UserInputError(`Unknown feature "${id}". ${formatSuggestions(index, id)}`)
}
