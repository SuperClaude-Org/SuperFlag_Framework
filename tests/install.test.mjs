import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { buildHookCommand } from "../dist/install.js";

test("buildHookCommand uses python3 on Linux and macOS", () => {
  const hookPath = "/home/user/.claude/hooks/superflag.py";
  assert.equal(buildHookCommand(hookPath, "linux"), `python3 "${hookPath}"`);
  assert.equal(buildHookCommand(hookPath, "darwin"), `python3 "${hookPath}"`);
});

test("buildHookCommand uses python on Windows", () => {
  const hookPath = "C:\\Users\\user\\.claude\\hooks\\superflag.py";
  assert.equal(buildHookCommand(hookPath, "win32"), `python "${hookPath}"`);
});

// The whole installer, in a home folder of its own.
const cli = fileURLToPath(new URL("../dist/index.js", import.meta.url));
const windows = process.platform === "win32";

function home(files = {}) {
  const dir = mkdtempSync(join(tmpdir(), "superflag-"));
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), text.replaceAll("@HOOK@", JSON.stringify(hookIn(dir)).slice(1, -1)));
  }
  return dir;
}
const hookIn = (dir) => join(dir, ".claude", "hooks", "superflag.py");
const superflag = (dir, ...args) =>
  execFileSync(process.execPath, [cli, ...args], { env: { ...process.env, HOME: dir, USERPROFILE: dir }, encoding: "utf8" });
const settingsOf = (dir) => JSON.parse(readFileSync(join(dir, ".claude", "settings.json"), "utf8"));
const commandsOf = (dir) =>
  settingsOf(dir).hooks.UserPromptSubmit.flatMap((e) => e.hooks).map((h) => h.command.replace(hookIn(dir), "HOOK"));
const settings = (...commands) =>
  JSON.stringify({ model: "opus", hooks: { UserPromptSubmit: commands.map((command) => ({ matcher: "", hooks: [{ type: "command", command }] })) } });
const now = windows ? 'python "HOOK"' : 'python3 "HOOK"';

test("a first install keeps the other settings, and a second one changes nothing", () => {
  const dir = home({ ".claude/settings.json": settings("mine.sh") });
  superflag(dir, "install", "cc");
  superflag(dir, "install", "cc");
  assert.deepEqual(commandsOf(dir), ["mine.sh", now]);
  assert.equal(settingsOf(dir).model, "opus");
});

test("the command of an earlier version is replaced, not added to", () => {
  const dir = home({ ".claude/settings.json": settings("mine.sh", 'python "@HOOK@"') });
  superflag(dir, "install", "cc");
  assert.deepEqual(commandsOf(dir), ["mine.sh", now]);
});

test("a Python the user has chosen stays", () => {
  const dir = home({ ".claude/settings.json": settings('/opt/venv/bin/python "@HOOK@"') });
  superflag(dir, "install", "cc");
  assert.deepEqual(commandsOf(dir), ['/opt/venv/bin/python "HOOK"']);
});

test("beside a working command the old one goes", { skip: windows }, () => {
  const dir = home({ ".claude/settings.json": settings("mine.sh", 'python "@HOOK@"', 'python3 "@HOOK@"') });
  superflag(dir, "install", "cc");
  assert.deepEqual(commandsOf(dir), ["mine.sh", 'python3 "HOOK"']);
});

test("uninstall takes only its own hook", () => {
  const dir = home({ ".claude/settings.json": settings("mine.sh") });
  superflag(dir, "install", "cc");
  superflag(dir, "uninstall", "cc");
  assert.deepEqual(commandsOf(dir), ["mine.sh"]);
});

for (const [target, file, text] of [
  ["cc", ".claude/settings.json", '{"model": "opus",}'],
  ["cc", ".claude.json", '{"projects": {"a": 1},}'],
  ["gemini", ".gemini/settings.json", '{\n  // my theme\n  "theme": "dark"\n}'],
  ["cn", ".continue/config.yaml", "models:\n  - name: mine\n bad: [\n"],
]) {
  test(`${file} with a syntax error is left as it is, and the installer says so`, () => {
    const dir = home({ [file]: text });
    const out = superflag(dir, "install", target);
    assert.equal(readFileSync(join(dir, file), "utf8"), text);
    assert.match(out, /\[FAIL\].*left unchanged/);
  });
}

test("a missing, an empty and a comment-only file are started new", () => {
  const dir = home({ ".claude/settings.json": "", ".continue/config.yaml": "# nothing yet\n" });
  superflag(dir, "install", "cc");
  superflag(dir, "install", "cn");
  assert.deepEqual(commandsOf(dir), [now]);
  assert.ok(JSON.parse(readFileSync(join(dir, ".claude.json"), "utf8")).mcpServers.superflag);
  assert.match(readFileSync(join(dir, ".continue/config.yaml"), "utf8"), /SuperFlag/);
});
