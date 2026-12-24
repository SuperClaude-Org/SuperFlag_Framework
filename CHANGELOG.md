# Changelog

[한국어](CHANGELOG.ko.md) (from 3.1.6)

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [3.1.6] - 2026-12-24

**Installing SuperFlag no longer replaces a settings file that has a syntax error.**

### What was wrong

When `superflag install` could not read a settings file, because of a comma too many or a comment in it, it started the file new and reported success. The other settings in it were gone, without a backup. This concerns `~/.claude/settings.json`, `~/.claude.json`, `~/.gemini/settings.json` and `~/.continue/config.yaml`, with versions up to 3.1.5.

On systems that have `python3` but no `python`, such as Ubuntu and WSL, the Claude Code hook did not run.

### How it is fixed

- A settings file with a syntax error stays as it is. The installer names the file and asks you to correct it.
- The hook is registered with `python3` on macOS and Linux (#1, contributed by dheerajc8073 in #2). Installing again replaces the old command; a Python that you have chosen for the hook stays.

### Changed

- Node.js 18 or later is needed, as the libraries already required.

### How to update

`npm install -g @superclaude-org/superflag@latest`, then `superflag install cc`, then restart Claude Code. If an earlier install emptied a settings file, restore it from your own backup; SuperFlag kept none.

## [3.1.5] - 2026-04-16

### Added
- `superflag update` subcommand — syncs `~/.superflag/flags.yaml` with the bundled version
  - Automatically backs up the existing file to `~/.superflag/flags.yaml.<ISO-timestamp>.bak` before overwriting
  - Prints a clear diff-style report and reminds the user to restart their MCP client
  - Works as both a first-time setup and an ongoing update path

### Fixed
- Users on pre-v4.0 flag definitions (e.g. missing `--skill`, `--team`, `--integrity`, `--evolve`)
  can now pull in the latest bundled flags without manually deleting or editing their local YAML.

## [3.1.4] - Previous

- Sync `version.ts` to 3.1.4 for correct build output.
- README updated to reflect the current 21 flags and project state.

## [3.1.3] - Previous

- Extract `SUPERFLAG.md` content from hardcoded string to file read.
- Resolve all 16 security vulnerabilities via `npm audit fix`.
- Merge `flags.yaml` v4.0 3-Layer architecture and `SUPERFLAG.md` from dev branch.

## [3.1.2] - Previous

- Add automatic MCP server registration for all platforms.
- Update `--save` directive with AI-ready SuperFlag handoff template.

## [3.1.0] - Previous

- Complete TypeScript migration and enhanced message handling.
- Platform support improvements across Claude Code, Gemini CLI, and Continue.
