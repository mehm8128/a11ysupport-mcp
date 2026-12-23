import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { createMcpHandler } from '@modelcontextprotocol/server'
import { afterEach, describe, expect, it } from 'vitest'
import { createDataSource, type FetchLike } from '../src/data-source.ts'
import { createServer } from '../src/server.ts'
import { atBrowsers, buttonFeature, featureIndex } from './fixtures.ts'

const BASE_URL = 'https://a11ysupport.test'

const routes: Record<string, unknown> = {
  '/features.json': featureIndex,
  '/ATBrowsers.json': atBrowsers,
  '/api/tech/html/button_element': { feature: buttonFeature, relatedFeatures: [] }
}

const fixtureFetch: FetchLike = async (url) => {
  const body = routes[new URL(url).pathname]
  return body === undefined ? new Response('Not found', { status: 404 }) : Response.json(body)
}

let cleanup: (() => Promise<void>) | undefined

afterEach(async () => {
  await cleanup?.()
  cleanup = undefined
})

const callTool = async (
  name: string,
  args: Record<string, unknown>,
  fetch: FetchLike = fixtureFetch
) => {
  const handler = createMcpHandler(() =>
    createServer(createDataSource({ baseUrl: BASE_URL, fetch }))
  )
  const client = new Client(
    { name: 'test', version: '1.0.0' },
    { versionNegotiation: { mode: 'auto' } }
  )
  await client.connect(
    new StreamableHTTPClientTransport(new URL('http://test.local/mcp'), {
      fetch: (url, init) => handler.fetch(new Request(url, init))
    })
  )
  cleanup = async () => {
    await client.close()
    await handler.close()
  }
  const result = await client.callTool({ name, arguments: args })
  const text = (result.content as { type: string; text?: string }[])
    .map((block) => block.text ?? '')
    .join('\n')
  return { isError: result.isError ?? false, text }
}

describe('get_feature_support', () => {
  it('returns the support matrix including extended ATs with results', async () => {
    const { isError, text } = await callTool('get_feature_support', { id: 'button_element' })

    expect(isError).toBe(false)
    expect(text).toContain(`${BASE_URL}/tech/html/button_element`)
    expect(text).toContain(
      '| NVDA | Firefox | no | no | unknown | 2024-01-01 (NVDA 2024.1, Firefox 120) |'
    )
    expect(text).toContain('| VoiceOver (iOS) | Safari | partial † | partial † | unknown | never |')
    expect(text).toContain(
      '| PC-Talker Neo (extended) | Chrome | yes | yes | no | 2026-12-02 (PC-Talker 2610, Chrome 158) |'
    )
    // The feature does not apply to keyboard users.
    expect(text).not.toContain('Android Keyboard')
  })

  it('filters by AT', async () => {
    const { text } = await callTool('get_feature_support', {
      id: 'html/button_element',
      at: ['vc']
    })

    expect(text).toContain('| Dragon Naturally Speaking | Chrome |')
    expect(text).not.toContain('| NVDA |')
  })

  it('notes requested ATs without results', async () => {
    const { text } = await callTool('get_feature_support', {
      id: 'html/button_element',
      at: ['dragon_mac']
    })

    expect(text).toContain(
      'No recorded results on a11ysupport.io for: Dragon Professional (macOS).'
    )
  })

  it('suggests features when the ID is unknown', async () => {
    const { isError, text } = await callTool('get_feature_support', { id: 'html/button' })

    expect(isError).toBe(true)
    expect(text).toBe(
      'Unknown feature "html/button". Did you mean: `html/button_element`, `aria/button_role`, `html/input(type-button)_element`?'
    )
  })

  it('reports network failures', async () => {
    const { isError, text } = await callTool(
      'get_feature_support',
      { id: 'html/button_element' },
      async () => {
        throw new Error('getaddrinfo ENOTFOUND')
      }
    )

    expect(isError).toBe(true)
    expect(text).toBe('Failed to load data from a11ysupport.io: getaddrinfo ENOTFOUND')
  })
})

describe('get_support_details', () => {
  it('returns AT output, notes and test links for published tests', async () => {
    const { isError, text } = await callTool('get_support_details', {
      id: 'html/button_element',
      at: 'nvda'
    })

    expect(isError).toBe(false)
    expect(text).toContain(`Test HTML: ${BASE_URL}/tests/html/html/buttons.html`)
    expect(text).toContain(`Test page: ${BASE_URL}/tests/tech__html__buttons`)
    expect(text).toContain('Tested 2025-01-01: NVDA 2025.1, Chrome 130, Windows 11')
    expect(text).toContain('  - Read next item (Down arrow) on `button` → "apply, button" — pass')
    expect(text).toContain('  - Notes: Name is not announced.')
    expect(text).toContain('- Not tested: `provide_shortcuts`')
    expect(text).not.toContain('Draft button test')
    expect(text).not.toContain('+ IE')
  })

  it('validates the browser against the AT', async () => {
    const { isError, text } = await callTool('get_support_details', {
      id: 'html/button_element',
      at: 'NVDA',
      browser: 'safari'
    })

    expect(isError).toBe(true)
    expect(text).toBe(
      'NVDA is not tested with "safari". Valid browsers: `chrome`, `firefox`, `ie`.'
    )
  })
})

describe('search_features', () => {
  it('rejects invalid arguments', async () => {
    const { isError, text } = await callTool('search_features', { limit: 0 })

    expect(isError).toBe(true)
    expect(text).toContain('limit')
  })

  it('lists matching features with their support summary', async () => {
    const { text } = await callTool('search_features', { query: 'checkbox' })

    expect(text).toContain(
      '- `html/input(type-checkbox)_element` — input[type="checkbox"] element (core support: SR: supported · VC: unknown · KB: unknown)'
    )
  })
})
