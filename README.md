# SuperFlag

**Loads the instructions an AI assistant needs, only when it needs them.** You add a flag such as `--analyze` to a request; the model fetches that flag's instructions through an MCP tool, and nothing else takes up its context.

[![npm](https://img.shields.io/npm/v/@superclaude-org/superflag)](https://www.npmjs.com/package/@superclaude-org/superflag)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6)
[![License: MIT](https://img.shields.io/badge/License-MIT-lightgrey)](LICENSE)

[한국어 README](README.ko.md) · [Changelog](CHANGELOG.md)

```
Fix this bug --analyze --strict
Refactor this module --auto
```

## Why

Detailed instructions make an assistant better, up to a point. The longer they get, the more of them the model misses, and even a small request pays for all of them. SuperFlag keeps the instructions outside the conversation and brings in only those that fit the request.

## Architecture

<img src="docs/architecture-en.png" width="520" alt="The UserPromptSubmit hook finds a flag in the prompt and tells the LLM to call get_directives; the MCP server returns that flag's instructions from flags.yaml">

| Part | What it does | Built with |
|---|---|---|
| MCP server | takes flag names, returns their instructions | TypeScript, MCP SDK, stdio |
| `UserPromptSubmit` hook | finds flags in the prompt and points the model to the tool (Claude Code) | Python |
| `SUPERFLAG.md` | the list the model always sees: each flag's name and one line | Markdown, referenced from `CLAUDE.md` / `GEMINI.md` |
| `flags.yaml` | the full instructions of all 21 flags | YAML, in `~/.superflag/` |

In Gemini CLI and Continue there is no hook: `SUPERFLAG.md`, or a rule in `config.yaml`, tells the model to call the tool.

### How the design came about

<img src="docs/steps-en.png" width="520" alt="From putting everything in, to picking with embedding search, to letting the LLM fetch it over MCP">

- **Embedding search picked too eagerly.** The design before this one chose instructions by similarity to the prompt. It also brought in some that only sounded alike, and every user would have needed an embedding model.
- **The model knows the conversation best**, so it chooses. It sees only names and one-line descriptions, and calls `get_directives` for the full text.
- **The hook makes sure the tool is called.** When a flag is in the prompt, it adds a reminder to that prompt.
- **Nothing is sent twice.** The server remembers which flags are active in the session and answers a repeat with a short note. `--reset` starts over.

SuperFlag was first released on 12 September 2025, under the name Context Engine MCP. Agent Skills, announced by Anthropic on 16 October 2025, work along the same line: a name and a short description first, the full text when it is needed.

## Install

```bash
npm install -g @superclaude-org/superflag
superflag install          # choose the platforms
```

| Command | Platform | What it sets up |
|---|---|---|
| `superflag install cc` | Claude Code | `~/.claude/SUPERFLAG.md`, a reference in `CLAUDE.md`, the hook `~/.claude/hooks/superflag.py` |
| `superflag install gemini` | Gemini CLI | `~/.gemini/SUPERFLAG.md`, a reference in `GEMINI.md`, the entry in `settings.json` |
| `superflag install cn` | Continue | a rule in `~/.continue/config.yaml`, `~/.continue/mcpServers/superflag.yaml` |
| `superflag install all` | all of them | |

It registers the MCP server too. Restart the assistant afterwards. Needed: Node.js 18 or later and, for the Claude Code hook, Python 3 with PyYAML (`python3 -m pip install pyyaml`).

<details>
<summary>Register the MCP server by hand</summary>

**Claude Code**

```bash
claude mcp add superflag npx @superclaude-org/superflag@latest -s user
```

**Gemini CLI** (`~/.gemini/settings.json`)

```json
{
  "mcpServers": {
    "superflag": {
      "type": "stdio",
      "command": "npx",
      "args": ["@superclaude-org/superflag@latest"],
      "env": {}
    }
  }
}
```

**Continue** (`~/.continue/mcpServers/superflag.yaml`)

```yaml
name: SuperFlag
command: npx
args:
  - '@superclaude-org/superflag@latest'
env: {}
```

</details>

## Use

Write flags anywhere in a request.

```
Fix this bug --analyze --strict
Write the docs --save --explain
Optimize this function --performance --lean
Build this with three agents --team-3 --todo
```

| You write | What happens |
|---|---|
| `--auto` | the model picks the flags |
| `--auto --strict` | `--strict` applies, and the model may add others |
| `--strict` | only `--strict` applies |
| `--reset --todo` | the session's flags are cleared, then `--todo` is loaded |

Use `--reset` when you switch to another task, or when the instructions are no longer in the conversation, for example after `/clear` or `/compact`.

### The 21 flags

#### Analysis & Optimization
| Flag | Purpose |
|------|---------|
| `--analyze` | Multi-perspective evidence-based analysis with 3+ independent perspectives |
| `--performance` | Measure-first optimization with baseline metrics and ROI calculation |
| `--refactor` | Safe atomic refactoring with continuous test verification |
| `--strict` | Zero-error transparent execution with verify-before-claim |
| `--lean` | Minimal resource-efficient implementation eliminating waste |

#### Discovery & Documentation
| Flag | Purpose |
|------|---------|
| `--discover` | Research-first solution selection with 3+ alternatives comparison |
| `--explain` | Progressive domain-expert disclosure from overview to details |
| `--save` | Document development context for seamless continuation |
| `--load` | Load and verify handoff context against git reality |

#### Workflow Management
| Flag | Purpose |
|------|---------|
| `--team` | Multi-agent coordination with optional count (`--team-N`) |
| `--skill` | Context-aware skill invocation — auto-selects appropriate skill |
| `--todo` | Scope-locked task tracking with real-time progress |
| `--seq` | Dependency-ordered sequential execution with checkpoints |
| `--collab` | Evidence-anchored peer collaboration with quantitative validation |

#### Output Control
| Flag | Purpose |
|------|---------|
| `--concise` | Precise professional content prioritizing accuracy over brevity |
| `--git` | Anonymous atomic commits with ASCII-only WHY-focused messages |
| `--readonly` | Analysis-only mode with absolute no-modification guarantee |

#### Execution Discipline
| Flag | Purpose |
|------|---------|
| `--integrity` | Verification-before-claim with evidence for every assertion |
| `--evolve` | Monotonic forward improvement with regression prevention |

#### Meta Control
| Flag | Purpose |
|------|---------|
| `--reset` | Clear session and force fresh directives |
| `--auto` | Grant autonomous flag selection authority |

## Update, change, remove

```bash
npm install -g @superclaude-org/superflag@latest
superflag update           # bring ~/.superflag/flags.yaml up to date; the old file is kept as a .bak
superflag uninstall        # choose what to remove; or: uninstall cc | gemini | cn | all
```

To change what a flag says, edit `~/.superflag/flags.yaml`. Every platform reads this one file. `superflag update` replaces it, so copy your changes back from the `.bak` file afterwards.

## Troubleshooting

- **A flag does nothing:** restart the assistant, then check the server (`claude mcp list` in Claude Code).
- **The server is not listed:** register it by hand, see [Install](#install).
- **The Claude Code hook stays silent:** it needs PyYAML in the `python3` it runs with. Versions up to 3.1.5 registered it with `python`; `superflag install cc` corrects that. To use another Python, change the command in `~/.claude/settings.json`; installing again keeps it.
- **The installer says that a settings file has a syntax error:** correct the file, often a comma too many or a comment, and install again. It was left unchanged.

## Development

```bash
git clone https://github.com/SuperClaude-Org/SuperFlag_Framework.git
cd SuperFlag_Framework
npm install
npm run build
npm link
superflag --version
```

| File | Holds |
|---|---|
| `src/server.ts` | the MCP server and `get_directives` |
| `src/session.ts` | which flags are active in a session |
| `src/directives.ts` | reading `flags.yaml` |
| `src/install.ts` | install, update, uninstall |
| `hooks/superflag.py` | the Claude Code hook |
| `flags.yaml`, `SUPERFLAG.md` | the flags' instructions, and the list the model sees |

## Thanks

SuperFlag grew out of the [SuperClaude Framework](https://github.com/SuperClaude-Org/SuperClaude_Framework) and the [SuperGemini Framework](https://github.com/SuperClaude-Org/SuperGemini_Framework). Special thanks to [@NomenAK](https://github.com/NomenAK) and [@mithun50](https://github.com/mithun50) of [SuperClaude-Org](https://github.com/SuperClaude-Org), whose work made this possible.

## License

MIT
