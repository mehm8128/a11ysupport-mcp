import type {
  AtBrowsers,
  FeatureDetail,
  FeatureDetailResponse,
  FeatureIndexEntry
} from './types.ts'

export const DEFAULT_BASE_URL = 'https://a11ysupport.io'

const DEFAULT_TTL_MS = 12 * 60 * 60 * 1000
const DEFAULT_MAX_CACHE_ENTRIES = 32
const REQUEST_TIMEOUT_MS = 60_000

export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>

export interface DataSourceOptions {
  baseUrl?: string
  fetch?: FetchLike
  ttlMs?: number
  maxCacheEntries?: number
  userAgent?: string
}

export class NotFoundError extends Error {
  override name = 'NotFoundError'
}

interface CacheEntry {
  expiresAt: number
  value: Promise<unknown>
}

/**
 * Fetches data from a11ysupport.io and keeps it in a small in-memory LRU cache.
 * Feature detail payloads are several MB each, so the cache is bounded.
 */
export const createDataSource = (options: DataSourceOptions = {}) => {
  const baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, '')
  const fetchImpl = options.fetch ?? ((url, init) => fetch(url, init))
  const ttlMs = options.ttlMs ?? DEFAULT_TTL_MS
  const maxCacheEntries = options.maxCacheEntries ?? DEFAULT_MAX_CACHE_ENTRIES
  const userAgent =
    options.userAgent ?? 'a11ysupport-mcp (+https://github.com/mehm8128/a11ysupport-mcp)'
  const cache = new Map<string, CacheEntry>()

  const load = async (url: string): Promise<unknown> => {
    const response = await fetchImpl(url, {
      headers: { accept: 'application/json', 'user-agent': userAgent },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    })
    if (response.status === 404) {
      throw new NotFoundError(`Not found on a11ysupport.io: ${url}`)
    }
    if (!response.ok) {
      throw new Error(`Request to ${url} failed with HTTP ${response.status}`)
    }
    return response.json()
  }

  const getJson = <T>(path: string): Promise<T> => {
    const url = `${baseUrl}${path}`
    const now = Date.now()
    const cached = cache.get(url)
    if (cached && cached.expiresAt > now) {
      // Re-insert to mark as most recently used.
      cache.delete(url)
      cache.set(url, cached)
      return cached.value as Promise<T>
    }

    const value = load(url)
    cache.delete(url)
    cache.set(url, { expiresAt: now + ttlMs, value })
    value.catch(() => {
      if (cache.get(url)?.value === value) {
        cache.delete(url)
      }
    })

    while (cache.size > maxCacheEntries) {
      const oldest = cache.keys().next().value
      if (oldest === undefined) break
      cache.delete(oldest)
    }

    return value as Promise<T>
  }

  return {
    baseUrl,

    getFeatureIndex: (): Promise<FeatureIndexEntry[]> => getJson('/features.json'),

    getAtBrowsers: async (): Promise<AtBrowsers> => {
      const atBrowsers = await getJson<AtBrowsers>('/ATBrowsers.json')
      // The object key is authoritative; some entries upstream have a wrong `id` (e.g. and_kb).
      for (const [key, at] of Object.entries(atBrowsers.at)) {
        at.id = key
      }
      return atBrowsers
    },

    getFeature: async (techId: string, featureId: string): Promise<FeatureDetail> => {
      const response = await getJson<FeatureDetailResponse>(
        `/api/tech/${encodeURIComponent(techId)}/${encodeURIComponent(featureId)}`
      )
      return response.feature
    },

    featureUrl: (techId: string, featureId: string): string =>
      `${baseUrl}/tech/${techId}/${featureId}`,

    testUrl: (testId: string): string => `${baseUrl}/tests/${testId.replaceAll('/', '__')}`,

    testHtmlUrl: (htmlFile: string): string =>
      /^https?:\/\//.test(htmlFile) ? htmlFile : `${baseUrl}/tests/html/${htmlFile}`
  }
}

export type DataSource = ReturnType<typeof createDataSource>
