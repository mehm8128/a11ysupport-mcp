import { describe, expect, it, vi } from 'vitest'
import { createDataSource, NotFoundError, type FetchLike } from '../src/data-source.ts'
import { atBrowsers, featureIndex } from './fixtures.ts'

describe('createDataSource', () => {
  it('caches successful responses', async () => {
    const fetch = vi.fn<FetchLike>(async () => Response.json(featureIndex))
    const dataSource = createDataSource({ fetch })

    await dataSource.getFeatureIndex()
    await dataSource.getFeatureIndex()

    expect(fetch).toHaveBeenCalledTimes(1)
    expect(fetch).toHaveBeenCalledWith('https://a11ysupport.io/features.json', expect.anything())
  })

  it('does not cache failures', async () => {
    const fetch = vi
      .fn<FetchLike>()
      .mockResolvedValueOnce(new Response('', { status: 500 }))
      .mockResolvedValueOnce(Response.json(featureIndex))
    const dataSource = createDataSource({ fetch })

    await expect(dataSource.getFeatureIndex()).rejects.toThrow('HTTP 500')
    await expect(dataSource.getFeatureIndex()).resolves.toEqual(featureIndex)
  })

  it('throws NotFoundError for 404 responses', async () => {
    const dataSource = createDataSource({
      fetch: async () => new Response('', { status: 404 })
    })

    await expect(dataSource.getFeature('html', 'nope')).rejects.toBeInstanceOf(NotFoundError)
  })

  it('uses object keys as AT IDs', async () => {
    const upstream = {
      ...atBrowsers,
      at: { ...atBrowsers.at, and_kb: { ...atBrowsers.at.and_kb!, id: 'win_kb' } }
    }
    const dataSource = createDataSource({ fetch: async () => Response.json(upstream) })

    const result = await dataSource.getAtBrowsers()

    expect(result.at.and_kb?.id).toBe('and_kb')
  })
})
