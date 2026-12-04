import test from "node:test";
import assert from "node:assert/strict";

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
