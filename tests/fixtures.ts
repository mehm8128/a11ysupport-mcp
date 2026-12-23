import type {
  AtBrowsers,
  BrowserResult,
  FeatureDetail,
  FeatureIndexEntry,
  TestAssertion
} from '../src/types.ts'

export const atBrowsers: AtBrowsers = {
  types: ['sr', 'vc', 'kb'],
  core_at: ['nvda', 'vo_ios', 'dragon_win', 'and_kb'],
  extended_at: ['pc_talker', 'dragon_mac'],
  at: {
    nvda: {
      id: 'nvda',
      type: 'sr',
      title: 'NVDA',
      os: 'Windows',
      core_browsers: ['chrome', 'firefox'],
      extended_browsers: ['ie'],
      commands: { next_item: { name: 'Read next item', command: 'Down arrow' } }
    },
    vo_ios: {
      id: 'vo_ios',
      type: 'sr',
      title: 'VoiceOver (iOS)',
      os: 'iOS',
      core_browsers: ['ios_saf'],
      extended_browsers: []
    },
    dragon_win: {
      id: 'dragon_win',
      type: 'vc',
      title: 'Dragon Naturally Speaking',
      short_title: 'Dragon',
      core_browsers: ['chrome'],
      extended_browsers: []
    },
    and_kb: {
      id: 'and_kb',
      type: 'kb',
      title: 'Android Keyboard',
      core_browsers: ['and_chr'],
      extended_browsers: []
    },
    pc_talker: {
      id: 'pc_talker',
      type: 'sr',
      title: 'PC-Talker Neo',
      short_title: 'PC-Talker',
      core_browsers: ['chrome'],
      extended_browsers: ['firefox']
    },
    dragon_mac: {
      id: 'dragon_mac',
      type: 'vc',
      title: 'Dragon Professional (macOS)',
      core_browsers: ['safari'],
      extended_browsers: []
    }
  },
  browsers: {
    chrome: { title: 'Chrome' },
    firefox: { title: 'Firefox' },
    ie: { title: 'IE' },
    ios_saf: { title: 'Safari' },
    safari: { title: 'Safari' },
    and_chr: { title: 'Chrome' }
  }
}

const entry = (techId: string, id: string, title: string): FeatureIndexEntry => ({
  techId,
  id,
  title,
  keywords_string: title,
  core_support_string: { sr: { class: 'ye', string: 'supported' }, vc: 'unknown' }
})

export const featureIndex: FeatureIndexEntry[] = [
  entry('aria', 'button_role', 'button role'),
  entry('html', 'button_element', 'button element'),
  entry('html', 'input(type-button)_element', 'input[type="button"] element'),
  entry('html', 'input(type-checkbox)_element', 'input[type="checkbox"] element'),
  entry('aria', 'aria-labelledby_attribute', 'aria-labelledby attribute'),
  entry('aria', 'aria-label_attribute', 'aria-label attribute'),
  entry('aria', 'alertdialog_role', 'alertdialog role'),
  entry('aria', 'dialog_role', 'dialog role'),
  entry('html', 'title_element', 'title element'),
  entry('svg', 'title_element', 'title element')
]

type ResultMap = Record<
  string,
  Record<string, Partial<BrowserResult> & Pick<BrowserResult, 'support'>>
>

const results = (map: ResultMap): TestAssertion['results'] =>
  Object.fromEntries(Object.entries(map).map(([at, browsers]) => [at, { browsers }]))

export const buttonFeature: FeatureDetail = {
  id: 'html/button_element',
  techId: 'html',
  title: 'button element',
  description: 'The button element represents a button.',
  supports_at: ['sr', 'vc'],
  core_support_string: {
    sr: { class: 'pa', string: 'partial (3/4)' },
    vc: { class: 'ye', string: 'supported' }
  },
  references: [{ title: 'HTML spec', url: 'https://html.spec.whatwg.org/#the-button-element' }],
  assertions: [
    {
      id: 'convey_name',
      title: 'convey its name',
      rationale: 'Users need to know what it does.',
      strength: { sr: 'MUST', vc: 'MUST', kb: 'NA' }
    },
    {
      id: 'provide_shortcuts',
      title: 'provide shortcuts',
      strength: { sr: 'SHOULD', vc: 'NA', kb: 'NA' }
    }
  ],
  tests: [
    {
      id: 'tech/html/buttons',
      title: 'Basic button test',
      html_file: 'html/buttons.html',
      versions: {
        nvda: {
          browsers: {
            chrome: {
              at_version: '2025.1',
              browser_version: '130',
              os_version: 'Windows 11',
              date: '2025-01-01'
            },
            firefox: { at_version: '2024.1', browser_version: '120', date: '2024-01-01' }
          }
        },
        pc_talker: {
          browsers: { chrome: { at_version: '2610', browser_version: '158', date: '2026-12-02' } }
        }
      },
      assertions: [
        {
          feature_id: 'html/button_element',
          feature_assertion_id: 'convey_name',
          results: results({
            nvda: {
              chrome: {
                support: 'y',
                output: [
                  {
                    command: 'next_item',
                    css_target: 'button',
                    output: '"apply, button"',
                    result: 'pass'
                  }
                ]
              },
              firefox: { support: 'n', notes: 'Name is not announced.' },
              ie: { support: 'u' }
            },
            vo_ios: { ios_saf: { support: 'p', some_support_behind_settings: true } },
            dragon_win: { chrome: { support: 'y' } },
            and_kb: { and_chr: { support: 'na' } },
            pc_talker: { chrome: { support: 'y' }, firefox: { support: 'u' } }
          })
        },
        {
          feature_id: 'html/button_element',
          feature_assertion_id: 'provide_shortcuts',
          results: results({
            nvda: { chrome: { support: 'y' }, firefox: { support: 'u' }, ie: { support: 'u' } },
            pc_talker: { chrome: { support: 'n' } }
          })
        },
        {
          feature_id: 'aria/button_role',
          feature_assertion_id: 'convey_name',
          results: results({ nvda: { chrome: { support: 'n' } } })
        }
      ]
    },
    {
      id: 'tech/html/buttons-draft',
      title: 'Draft button test',
      status: 'DRAFT',
      assertions: [
        {
          feature_id: 'html/button_element',
          feature_assertion_id: 'convey_name',
          results: results({
            nvda: { firefox: { support: 'y' } },
            pc_talker: { firefox: { support: 'y' } }
          })
        }
      ]
    }
  ]
}
