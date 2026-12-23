# a11ysupport-mcp

An [MCP](https://modelcontextprotocol.io/) server that lets AI assistants look up how well assistive technologies (screen readers, voice control, keyboard) support HTML elements and attributes, ARIA roles and attributes, CSS and SVG features, using the test results published on [a11ysupport.io](https://a11ysupport.io/).

It answers questions like:

- "Is `aria-description` announced by VoiceOver on iOS?"
- "Which screen readers convey the `required` attribute on `<input>`?"
- "What exactly does NVDA + Firefox announce for `aria-describedby`, and when was that tested?"
- "Does PC-Talker convey `aria-expanded`?"

Support values are computed from the raw test results, so extended ATs such as PC-Talker Neo and Dragon (macOS) are included alongside the core set.

## Tools

| Tool | Description |
| --- | --- |
| `search_features` | Search features by element, attribute, role or keyword (`button`, `aria-label`, `<input type=checkbox>`, `dialog role`), optionally filtered by tech (`html`, `aria`, `css`, `svg`). Returns feature IDs with a core support summary. |
| `get_feature_support` | Support matrix for one feature: each assertion (e.g. "convey its name") per AT and browser, the overall result, last tested date and versions, spec references and related bug reports. Can be filtered by AT or AT type (`sr`, `vc`, `kb`). |
| `get_support_details` | Raw results behind a support value for one AT (and optionally one browser or assertion): commands used, actual AT output, pass/fail, notes, and tested AT/browser/OS versions, with links to the test pages. |
| `list_assistive_technologies` | Assistive technologies and browsers on a11ysupport.io, with the IDs accepted by the other tools. |

## Setup

Requires Node.js 26 or later.

```sh
git clone https://github.com/mehm8128/a11ysupport-mcp.git
cd a11ysupport-mcp
pnpm install
pnpm build
```

Then register `dist/index.mjs` as a stdio server in your MCP client. Replace `/path/to/a11ysupport-mcp` with the absolute path of the clone.

### VS Code

`.vscode/mcp.json`:

```json
{
  "servers": {
    "a11ysupport": {
      "type": "stdio",
      "command": "node",
      "args": ["/path/to/a11ysupport-mcp/dist/index.mjs"]
    }
  }
}
```

### GitHub Copilot CLI

`~/.copilot/mcp-config.json`:

```json
{
  "mcpServers": {
    "a11ysupport": {
      "type": "local",
      "command": "node",
      "args": ["/path/to/a11ysupport-mcp/dist/index.mjs"],
      "tools": ["*"]
    }
  }
}
```

### Claude Code

```sh
claude mcp add a11ysupport -- node /path/to/a11ysupport-mcp/dist/index.mjs
```

### Claude Desktop

`claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "a11ysupport": {
      "command": "node",
      "args": ["/path/to/a11ysupport-mcp/dist/index.mjs"]
    }
  }
}
```

### Zed

Zed `settings.json`:

```json
{
  "context_servers": {
    "a11ysupport": {
      "command": "node",
      "args": ["/path/to/a11ysupport-mcp/dist/index.mjs"]
    }
  }
}
```

## About the data

- All data comes from [a11ysupport.io](https://a11ysupport.io/) ([accessibilitysupported/a11ysupport.io](https://github.com/accessibilitysupported/a11ysupport.io)), maintained by Michael Fairchild and contributors. Please credit and support the project.
- The data is licensed under GPL-3.0. This server does not bundle it: it fetches the data from a11ysupport.io at runtime and caches it in memory for 12 hours.
- Results are community-contributed and some are years old. Always check the tested dates and versions in the output, and confirm with your own testing for important decisions.
- Coverage is limited to the features tested on a11ysupport.io (about 190 features, 67 of them HTML).

## Development

```sh
pnpm dev        # build in watch mode
pnpm test       # vitest
pnpm typecheck  # tsc
pnpm lint       # oxlint
pnpm format     # oxfmt
```

## License

MIT (code only; see [About the data](#about-the-data) for the data license)
