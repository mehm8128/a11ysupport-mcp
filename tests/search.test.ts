import { describe, expect, it } from 'vitest'
import { parseQualifiedId, qualifiedId, resolveBareId, searchFeatures } from '../src/search.ts'
import { featureIndex } from './fixtures.ts'

const ids = (query: string | undefined, tech?: string) =>
  searchFeatures(featureIndex, query, tech).map((hit) => qualifiedId(hit.entry))

describe('searchFeatures', () => {
  it('ranks exact element names first and prefers HTML on ties', () => {
    expect(ids('button')).toEqual([
      'html/button_element',
      'aria/button_role',
      'html/input(type-button)_element'
    ])
  })

  it.each([
    ['<input type="checkbox">', 'html/input(type-checkbox)_element'],
    ['aria-label', 'aria/aria-label_attribute'],
    ['role=dialog', 'aria/dialog_role'],
    ['aria/dialog_role', 'aria/dialog_role']
  ])('matches %s', (query, expected) => {
    expect(ids(query)[0]).toBe(expected)
  })

  it('filters by tech', () => {
    expect(ids('title', 'svg')).toEqual(['svg/title_element'])
  })

  it('lists every feature when the query is empty', () => {
    expect(ids('  ', 'html')).toEqual([
      'html/button_element',
      'html/input(type-button)_element',
      'html/input(type-checkbox)_element',
      'html/title_element'
    ])
  })

  it('returns nothing when not every token matches', () => {
    expect(ids('button dialog')).toEqual([])
  })
})

describe('parseQualifiedId', () => {
  it('accepts qualified IDs and feature URLs', () => {
    expect(parseQualifiedId('html/a(href)_element')).toEqual({
      techId: 'html',
      featureId: 'a(href)_element'
    })
    expect(parseQualifiedId('https://a11ysupport.io/tech/aria/dialog_role/')).toEqual({
      techId: 'aria',
      featureId: 'dialog_role'
    })
  })

  it('returns undefined for bare IDs', () => {
    expect(parseQualifiedId('button_element')).toBeUndefined()
  })
})

describe('resolveBareId', () => {
  it('resolves a unique bare ID', () => {
    expect(resolveBareId(featureIndex, 'dialog_role')).toEqual({
      techId: 'aria',
      featureId: 'dialog_role'
    })
  })

  it('rejects ambiguous IDs with candidates', () => {
    expect(() => resolveBareId(featureIndex, 'title_element')).toThrow(
      /html\/title_element.*svg\/title_element/
    )
  })

  it('suggests close matches for unknown IDs', () => {
    expect(() => resolveBareId(featureIndex, 'button')).toThrow(
      /Did you mean: `html\/button_element`/
    )
  })
})
