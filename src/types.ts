// Subset of the a11ysupport.io data model that this server relies on.

export type SupportValue = 'y' | 'n' | 'p' | 'u' | 'na'

export type AtType = 'sr' | 'vc' | 'kb'

export type Strength = 'MUST' | 'MUST NOT' | 'SHOULD' | 'MAY' | 'NA'

export interface SupportString {
  class: string
  string: string
}

// Some precomputed summaries are a bare string such as "unknown" instead of an object.
export type SupportStringLike = SupportString | string

export interface Link {
  title: string
  url: string
}

export interface FeatureIndexEntry {
  id: string
  techId: string
  title: string
  keywords_string?: string
  supports_at?: AtType[]
  core_support_string?: Partial<Record<AtType, SupportStringLike>>
}

export interface AtCommand {
  command: string
  name: string
}

export interface AtInfo {
  id: string
  type: AtType
  title: string
  short_title?: string
  os?: string
  core_browsers: string[]
  extended_browsers: string[]
  url?: string
  commands?: Record<string, AtCommand>
}

export interface BrowserInfo {
  title: string
}

export interface AtBrowsers {
  types: AtType[]
  core_at: string[]
  extended_at: string[]
  at: Record<string, AtInfo>
  browsers: Record<string, BrowserInfo>
}

export interface FeatureAssertion {
  id: string
  title: string
  rationale?: string
  strength: Partial<Record<AtType, Strength>>
  examples?: string[]
}

export interface TestedVersion {
  at_version?: string
  browser_version?: string
  os_version?: string
  date?: string
}

export interface CommandOutput {
  command: string
  css_target?: string
  output?: string
  result?: string
  title?: string
  commandNotes?: string
  resultNotes?: string
}

export interface BrowserResult {
  support: SupportValue
  output?: CommandOutput[]
  notes?: string
  some_support_behind_settings?: boolean
}

export interface TestAssertion {
  feature_id: string
  feature_assertion_id: string
  applied_to_title?: string
  results: Record<string, { browsers: Record<string, BrowserResult> }>
}

export interface TestCase {
  id: string
  title: string
  status?: string
  html_file?: string
  versions?: Record<string, { browsers: Record<string, TestedVersion> }>
  assertions: TestAssertion[]
}

export interface FeatureDetail {
  // Fully qualified, e.g. "html/button_element".
  id: string
  techId: string
  title: string
  type?: string
  description?: string
  references?: Link[]
  related_issues?: Link[]
  supports_at?: AtType[]
  core_support_string?: Partial<Record<AtType, SupportStringLike>>
  core_must_support_string?: Partial<Record<AtType, SupportStringLike>>
  core_should_support_string?: Partial<Record<AtType, SupportStringLike>>
  core_may_support_string?: Partial<Record<AtType, SupportStringLike>>
  assertions: FeatureAssertion[]
  tests: TestCase[]
}

export interface FeatureDetailResponse {
  feature: FeatureDetail
}
