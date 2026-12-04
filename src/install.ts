import * as fs from "fs/promises";
import * as fsSync from "fs";
import * as path from "path";
import * as os from "os";
import chalk from "chalk";
import * as yaml from "js-yaml";
import inquirer from "inquirer";
import { VERSION } from "./version.js";
import { fileURLToPath } from "url";
import { dirname } from "path";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

interface InstallationTask {
  name: string;
  status: "OK" | "SKIP" | "FAIL";
  detail: string;
}

interface Platform {
  name: string;
  configDir: string;
  mainFile: string;
  contextFile: string;
  type: "markdown" | "yaml";
}

const PLATFORMS: Platform[] = [
  {
    name: "Claude Code",
    configDir: path.join(os.homedir(), ".claude"),
    mainFile: "CLAUDE.md",
    contextFile: "SUPERFLAG.md",
    type: "markdown"
  },
  {
    name: "Gemini CLI",
    configDir: path.join(os.homedir(), ".gemini"),
    mainFile: "GEMINI.md",
    contextFile: "SUPERFLAG.md",
    type: "markdown"
  },
  {
    name: "Continue",
    configDir: path.join(os.homedir(), ".continue"),
    mainFile: "config.yaml",
    contextFile: "",
    type: "yaml"
  }
];

export async function handleCommand(command: string, args: string[] = []): Promise<void> {
  // Handle version in install command
  if (args.includes("--version") || args.includes("-v")) {
    console.log(VERSION);
    process.exit(0);
  }

  // Check if --target argument is provided for non-interactive mode
  const targetIndex = args.indexOf("--target");
  const hasExplicitTarget = targetIndex !== -1 && args[targetIndex + 1];

  // Also check for direct target argument (e.g., "install cc")
  const directTarget = args.length > 0 && !args[0].startsWith("-") ? args[0] : null;
  const target = hasExplicitTarget ? args[targetIndex + 1] : directTarget;

  if (target) {
    // Non-interactive mode with explicit target
    if (command === "install") {
      await install(target);
    } else if (command === "uninstall") {
      await uninstall(target);
    } else if (command === "update") {
      await updateFlagsYaml();
    } else {
      console.error(chalk.red(`Unknown command: ${command}`));
      showUsage();
      process.exit(1);
    }
  } else {
    // Interactive mode - action determined by command
    if (command === "install") {
      await interactiveInstall();
    } else if (command === "uninstall") {
      await interactiveUninstall();
    } else if (command === "update") {
      await updateFlagsYaml();
    } else {
      console.error(chalk.red(`Unknown command: ${command}`));
      showUsage();
      process.exit(1);
    }
  }
}

async function interactiveInstall(): Promise<void> {
  console.log(chalk.cyan.bold("\n============================================================"));
  console.log(chalk.cyan.bold(`                SuperFlag v${VERSION} - Installer`));
  console.log(chalk.cyan.bold("============================================================\n"));

  // Check current installation status
  const installedPlatforms = await checkInstalledPlatforms();

  // Ask which platforms to install
  const platformChoices = PLATFORMS.map(p => ({
    name: installedPlatforms.includes(p.name)
      ? `${p.name} ${chalk.green("(installed)")}`
      : p.name,
    value: p.name,
    checked: !installedPlatforms.includes(p.name) // Pre-select non-installed platforms
  }));

  const platformAnswer = await inquirer.prompt([
    {
      type: "checkbox",
      name: "platforms",
      message: "Select platforms to install:",
      choices: platformChoices,
      validate: (answer) => {
        if (answer.length === 0) {
          return "Please select at least one platform.";
        }
        return true;
      }
    }
  ]);

  if (platformAnswer.platforms.length === 0) {
    console.log(chalk.yellow("No platforms selected. Exiting."));
    process.exit(0);
  }

  // Confirmation
  const confirmAnswer = await inquirer.prompt([
    {
      type: "confirm",
      name: "confirm",
      message: `Install SuperFlag for ${platformAnswer.platforms.join(", ")}?`,
      default: true
    }
  ]);

  if (!confirmAnswer.confirm) {
    console.log(chalk.gray("Operation cancelled."));
    process.exit(0);
  }

  await installInteractive(platformAnswer.platforms);
}

async function interactiveUninstall(): Promise<void> {
  console.log(chalk.yellow.bold("\n============================================================"));
  console.log(chalk.yellow.bold(`                SuperFlag v${VERSION} - Uninstaller`));
  console.log(chalk.yellow.bold("============================================================\n"));

  // Check current installation status
  const installedPlatforms = await checkInstalledPlatforms();

  if (installedPlatforms.length === 0) {
    console.log(chalk.yellow("SuperFlag is not installed on any platform."));
    process.exit(0);
  }

  // Ask which platforms to uninstall
  const platformChoices = PLATFORMS.map(p => ({
    name: installedPlatforms.includes(p.name)
      ? `${p.name} ${chalk.green("(installed)")}`
      : `${p.name} ${chalk.gray("(not installed)")}`,
    value: p.name,
    disabled: !installedPlatforms.includes(p.name),
    checked: installedPlatforms.includes(p.name) // Pre-select installed platforms
  }));

  const platformAnswer = await inquirer.prompt([
    {
      type: "checkbox",
      name: "platforms",
      message: "Select platforms to uninstall:",
      choices: platformChoices,
      validate: (answer) => {
        if (answer.length === 0) {
          return "Please select at least one platform.";
        }
        return true;
      }
    }
  ]);

  if (platformAnswer.platforms.length === 0) {
    console.log(chalk.yellow("No platforms selected. Exiting."));
    process.exit(0);
  }

  // Confirmation
  const confirmAnswer = await inquirer.prompt([
    {
      type: "confirm",
      name: "confirm",
      message: `Uninstall SuperFlag from ${platformAnswer.platforms.join(", ")}?`,
      default: true
    }
  ]);

  if (!confirmAnswer.confirm) {
    console.log(chalk.gray("Operation cancelled."));
    process.exit(0);
  }

  await uninstallInteractive(platformAnswer.platforms);
}

async function checkInstalledPlatforms(): Promise<string[]> {
  const installed: string[] = [];

  for (const platform of PLATFORMS) {
    try {
      if (platform.type === "markdown") {
        const mainPath = path.join(platform.configDir, platform.mainFile);
        const content = await fs.readFile(mainPath, "utf-8");
        if (content.includes("@SUPERFLAG.md")) {
          installed.push(platform.name);
        }
      } else if (platform.type === "yaml") {
        const configPath = path.join(platform.configDir, platform.mainFile);
        const content = await fs.readFile(configPath, "utf-8");
        const config = yaml.load(content) as any;
        if (config.rules?.some((rule: any) => rule.title === "SuperFlag")) {
          installed.push(platform.name);
        }
      }
    } catch {
      // Not installed or file doesn't exist
    }
  }

  return installed;
}

async function installInteractive(platformNames: string[]): Promise<void> {
  const tasks: InstallationTask[] = [];

  // 1. Setup flags.yaml
  const flagsPath = path.join(os.homedir(), ".superflag", "flags.yaml");
  if (await setupFlagsYaml(flagsPath)) {
    tasks.push({
      name: "Flags config",
      status: "OK",
      detail: "~/.superflag/flags.yaml",
    });
  } else {
    tasks.push({
      name: "Flags config",
      status: "SKIP",
      detail: "Already exists",
    });
  }

  // 2. Setup selected platforms
  const selectedPlatforms = PLATFORMS.filter(p => platformNames.includes(p.name));

  for (const platform of selectedPlatforms) {
    const result = await setupPlatform(platform, "install");
    tasks.push(result);

    // Setup Python hooks for Claude only
    if (platform.name === "Claude Code") {
      const hookResult = await setupPythonHooks();
      tasks.push({
        name: "Claude hooks",
        status: hookResult ? "OK" : "SKIP",
        detail: hookResult ? "~/.claude/hooks/" : "Already exists"
      });

      // Register hook in settings.json
      const settingsResult = await registerHookInSettings();
      tasks.push({
        name: "Claude settings",
        status: settingsResult ? "OK" : "SKIP",
        detail: settingsResult ? "Hook registered" : "Already registered"
      });
    }

    // Register MCP server for all platforms
    const mcpResult = await registerMcpServer(platform);
    tasks.push(mcpResult);
  }

  // Display results
  displayResults(tasks);

  // Show next steps
  showNextSteps(platformNames);
}

async function uninstallInteractive(platformNames: string[]): Promise<void> {
  const tasks: InstallationTask[] = [];

  // Remove from selected platforms
  const selectedPlatforms = PLATFORMS.filter(p => platformNames.includes(p.name));

  for (const platform of selectedPlatforms) {
    const result = await setupPlatform(platform, "uninstall");
    tasks.push(result);

    // Remove Python hooks for Claude only
    if (platform.name === "Claude Code") {
      const hookPath = path.join(os.homedir(), ".claude", "hooks", "superflag.py");
      if (await removeFile(hookPath)) {
        tasks.push({
          name: "Claude hooks",
          status: "OK",
          detail: "Removed",
        });
      } else {
        tasks.push({
          name: "Claude hooks",
          status: "SKIP",
          detail: "Not found",
        });
      }

      // Remove hook from settings.json
      const settingsResult = await unregisterHookFromSettings();
      tasks.push({
        name: "Claude settings",
        status: settingsResult ? "OK" : "SKIP",
        detail: settingsResult ? "Hook unregistered" : "Not found"
      });
    }

    // Unregister MCP server for all platforms
    const mcpResult = await unregisterMcpServer(platform);
    tasks.push(mcpResult);
  }

  displayResults(tasks);
}

async function install(targetArg: string): Promise<void> {
  console.log(chalk.cyan.bold("\n============================================================"));
  console.log(chalk.cyan.bold(`                SuperFlag v${VERSION} - Installer`));
  console.log(chalk.cyan.bold("============================================================\n"));

  const tasks: InstallationTask[] = [];

  // 1. Setup flags.yaml
  const flagsPath = path.join(os.homedir(), ".superflag", "flags.yaml");
  if (await setupFlagsYaml(flagsPath)) {
    tasks.push({
      name: "Flags config",
      status: "OK",
      detail: "~/.superflag/flags.yaml",
    });
  } else {
    tasks.push({
      name: "Flags config",
      status: "SKIP",
      detail: "Already exists",
    });
  }

  // 2. Setup platforms
  const platforms = getPlatforms(targetArg);

  for (const platform of platforms) {
    const result = await setupPlatform(platform, "install");
    tasks.push(result);

    // Setup Python hooks for Claude only
    if (platform.name === "Claude Code") {
      const hookResult = await setupPythonHooks();
      tasks.push({
        name: "Claude hooks",
        status: hookResult ? "OK" : "SKIP",
        detail: hookResult ? "~/.claude/hooks/" : "Already exists"
      });

      // Register hook in settings.json
      const settingsResult = await registerHookInSettings();
      tasks.push({
        name: "Claude settings",
        status: settingsResult ? "OK" : "SKIP",
        detail: settingsResult ? "Hook registered" : "Already registered"
      });
    }

    // Register MCP server for all platforms
    const mcpResult = await registerMcpServer(platform);
    tasks.push(mcpResult);
  }

  // Display results
  displayResults(tasks);

  // Show next steps
  const platformNames = platforms.map(p => p.name);
  showNextSteps(platformNames);
}

async function uninstall(targetArg: string): Promise<void> {
  console.log(chalk.yellow.bold("\n============================================================"));
  console.log(chalk.yellow.bold(`                SuperFlag v${VERSION} - Uninstaller`));
  console.log(chalk.yellow.bold("============================================================\n"));

  const tasks: InstallationTask[] = [];

  // Remove from platforms
  const platforms = getPlatforms(targetArg);

  for (const platform of platforms) {
    const result = await setupPlatform(platform, "uninstall");
    tasks.push(result);

    // Remove Python hooks for Claude only
    if (platform.name === "Claude Code") {
      const hookPath = path.join(os.homedir(), ".claude", "hooks", "superflag.py");
      if (await removeFile(hookPath)) {
        tasks.push({
          name: "Claude hooks",
          status: "OK",
          detail: "Removed",
        });
      } else {
        tasks.push({
          name: "Claude hooks",
          status: "SKIP",
          detail: "Not found",
        });
      }

      // Remove hook from settings.json
      const settingsResult = await unregisterHookFromSettings();
      tasks.push({
        name: "Claude settings",
        status: settingsResult ? "OK" : "SKIP",
        detail: settingsResult ? "Hook unregistered" : "Not found"
      });
    }

    // Unregister MCP server for all platforms
    const mcpResult = await unregisterMcpServer(platform);
    tasks.push(mcpResult);
  }

  displayResults(tasks);

  // Check if Claude Code was in the uninstall and show manual MCP removal note
  const claudeCodeIncluded = platforms.some(p => p.name === "Claude Code");
  if (claudeCodeIncluded) {
    console.log(chalk.yellow("\n⚠  Note: Remove Claude Code MCP server manually with:"));
    console.log(chalk.gray("   claude mcp remove superflag"));
  }
}

function showNextSteps(platformNames: string[]): void {
  console.log(chalk.yellow("\n📝 Next Steps:"));

  if (platformNames.includes("Claude Code")) {
    console.log(chalk.white("\nFor Claude Code:"));
    console.log(chalk.cyan("  1. Restart Claude Code"));
    console.log(chalk.cyan("  2. Verify connection: claude mcp list"));
  }

  if (platformNames.includes("Gemini CLI")) {
    console.log(chalk.white("\nFor Gemini CLI:"));
    console.log(chalk.cyan("  1. Restart Gemini CLI"));
    console.log(chalk.cyan("  2. MCP server already configured"));
  }

  if (platformNames.includes("Continue")) {
    console.log(chalk.white("\nFor Continue:"));
    console.log(chalk.cyan("  1. Restart VS Code with Continue extension"));
    console.log(chalk.cyan("  2. MCP server already configured"));
  }

  console.log(chalk.green("\n✅ Test with: \"Analyze this code --analyze --strict\""));
}

function showUsage(): void {
  console.log("\nUsage:");
  console.log("  Interactive mode:");
  console.log("    superflag-install install");
  console.log("    superflag-install uninstall");
  console.log("\n  Non-interactive mode:");
  console.log("    superflag-install install --target claude-code|gemini-cli|cn|all");
  console.log("    superflag-install uninstall --target claude-code|gemini-cli|cn|all");
}

function getPlatforms(targetArg: string): Platform[] {
  if (targetArg === "all") {
    return PLATFORMS;
  }

  const platformMap: Record<string, Platform> = {
    "claude-code": PLATFORMS[0],
    "cc": PLATFORMS[0],  // Add shortcut
    "gemini-cli": PLATFORMS[1],
    "gemini": PLATFORMS[1],  // Add shortcut
    "cn": PLATFORMS[2],
    "continue": PLATFORMS[2]  // Add full name
  };

  if (!platformMap[targetArg]) {
    console.error(chalk.red(`Error: Invalid target '${targetArg}'`));
    console.log(chalk.yellow("Valid targets: claude-code (cc), gemini-cli (gemini), cn (continue), all"));
    process.exit(1);
  }

  return [platformMap[targetArg]];
}

async function setupPlatform(platform: Platform, mode: "install" | "uninstall"): Promise<InstallationTask> {
  try {
    if (platform.type === "markdown") {
      if (mode === "install") {
        return await installMarkdownPlatform(platform);
      } else {
        return await uninstallMarkdownPlatform(platform);
      }
    } else if (platform.type === "yaml") {
      if (mode === "install") {
        return await installYamlPlatform(platform);
      } else {
        return await uninstallYamlPlatform(platform);
      }
    }

    return {
      name: platform.name,
      status: "FAIL",
      detail: "Unknown platform type"
    };
  } catch (error) {
    return {
      name: platform.name,
      status: "FAIL",
      detail: error instanceof Error ? error.message : "Unknown error"
    };
  }
}

async function installMarkdownPlatform(platform: Platform): Promise<InstallationTask> {
  // Create directory if needed
  await fs.mkdir(platform.configDir, { recursive: true });

  // 1. Create SUPERFLAG.md
  const contextPath = path.join(platform.configDir, platform.contextFile);
  await fs.writeFile(contextPath, getSuperflagMdContent(), "utf-8");

  // 2. Update main file (CLAUDE.md or GEMINI.md)
  const mainPath = path.join(platform.configDir, platform.mainFile);
  let mainContent = "";
  let fileExists = false;

  try {
    mainContent = await fs.readFile(mainPath, "utf-8");
    fileExists = true;
  } catch {
    // File doesn't exist, will create new
    mainContent = "";
  }

  // Check if already has @SUPERFLAG.md
  if (!mainContent.includes("@SUPERFLAG.md")) {
    // Add @SUPERFLAG.md at the end
    if (mainContent && !mainContent.endsWith("\n")) {
      mainContent += "\n";
    }
    mainContent += "@SUPERFLAG.md\n";
    await fs.writeFile(mainPath, mainContent, "utf-8");

    return {
      name: platform.name,
      status: "OK",
      detail: fileExists ? `${platform.mainFile} updated` : `${platform.mainFile} created`
    };
  }

  return {
    name: platform.name,
    status: "SKIP",
    detail: "@SUPERFLAG.md already exists"
  };
}

async function uninstallMarkdownPlatform(platform: Platform): Promise<InstallationTask> {
  let hasChanges = false;

  // 1. Remove SUPERFLAG.md file
  const contextPath = path.join(platform.configDir, platform.contextFile);
  if (await removeFile(contextPath)) {
    hasChanges = true;
  }

  // 2. Remove @SUPERFLAG.md from main file
  const mainPath = path.join(platform.configDir, platform.mainFile);
  try {
    let content = await fs.readFile(mainPath, "utf-8");
    // Remove all occurrences of @SUPERFLAG.md (with or without newline)
    const newContent = content.replace(/@SUPERFLAG\.md\n?/g, "");

    if (newContent !== content) {
      await fs.writeFile(mainPath, newContent, "utf-8");
      hasChanges = true;
    }
  } catch {
    // File doesn't exist, nothing to remove
  }

  return {
    name: platform.name,
    status: hasChanges ? "OK" : "SKIP",
    detail: hasChanges ? "Removed" : "Not found"
  };
}

async function installYamlPlatform(platform: Platform): Promise<InstallationTask> {
  // For Continue platform
  await fs.mkdir(platform.configDir, { recursive: true });

  const configPath = path.join(platform.configDir, platform.mainFile);
  let config: any = {};
  let fileExists = false;

  try {
    const content = await fs.readFile(configPath, "utf-8");
    config = yaml.load(content) || {};
    fileExists = true;
  } catch {
    // File doesn't exist, create new config
    config = {};
  }

  // Ensure rules array exists
  if (!config.rules) {
    config.rules = [];
  }

  // Check if SuperFlag rule already exists
  const hasSuperflag = config.rules.some((rule: any) =>
    rule.title === "SuperFlag"
  );

  if (!hasSuperflag) {
    // Add SuperFlag rule
    config.rules.push({
      title: "SuperFlag",
      pattern: "--\\w+",
      message: "Flag detected. Execute MCP: get_directives([detected_flags])\n" +
               "Available: --analyze, --strict, --performance, --refactor, --lean, --discover, " +
               "--explain, --save, --parallel, --todo, --seq, --concise, --git, --readonly, " +
               "--load, --collab, --reset, --auto"
    });

    const yamlStr = yaml.dump(config, {
      indent: 2,
      lineWidth: 120,
      noRefs: true
    });

    await fs.writeFile(configPath, yamlStr, "utf-8");

    return {
      name: platform.name,
      status: "OK",
      detail: fileExists ? "Rule added" : "config.yaml created"
    };
  }

  return {
    name: platform.name,
    status: "SKIP",
    detail: "Rule already exists"
  };
}

async function uninstallYamlPlatform(platform: Platform): Promise<InstallationTask> {
  const configPath = path.join(platform.configDir, platform.mainFile);

  try {
    const content = await fs.readFile(configPath, "utf-8");
    const config = yaml.load(content) as any;

    if (config.rules) {
      const originalLength = config.rules.length;
      // Remove SuperFlag rule
      config.rules = config.rules.filter((rule: any) =>
        rule.title !== "SuperFlag"
      );

      if (config.rules.length < originalLength) {
        const yamlStr = yaml.dump(config, {
          indent: 2,
          lineWidth: 120,
          noRefs: true
        });

        await fs.writeFile(configPath, yamlStr, "utf-8");

        return {
          name: platform.name,
          status: "OK",
          detail: "Rule removed"
        };
      }
    }
  } catch {
    // File doesn't exist or error reading
  }

  return {
    name: platform.name,
    status: "SKIP",
    detail: "Not found"
  };
}

async function setupFlagsYaml(flagsPath: string): Promise<boolean> {
  try {
    // Check if already exists
    await fs.access(flagsPath);
    return false; // Already exists
  } catch {
    // Create directory
    await fs.mkdir(path.dirname(flagsPath), { recursive: true });

    // Copy from package
    const sourcePath = path.join(__dirname, "..", "flags.yaml");
    try {
      await fs.copyFile(sourcePath, flagsPath);
    } catch {
      // Create from bundled content if copy fails
      const defaultContent = getDefaultFlagsYaml();
      await fs.writeFile(flagsPath, defaultContent, "utf-8");
    }

    return true;
  }
}

export async function updateFlagsYaml(): Promise<void> {
  const flagsPath = path.join(os.homedir(), ".superflag", "flags.yaml");
  const bundledPath = path.join(__dirname, "..", "flags.yaml");

  // Verify bundled source exists
  try {
    await fs.access(bundledPath);
  } catch {
    console.error(chalk.red(`Bundled flags.yaml not found at: ${bundledPath}`));
    console.error(chalk.red("Package installation may be corrupted. Try reinstalling."));
    process.exit(1);
  }

  // Ensure ~/.superflag/ exists
  await fs.mkdir(path.dirname(flagsPath), { recursive: true });

  // Backup existing file with timestamp suffix
  let backupPath: string | null = null;
  try {
    await fs.access(flagsPath);
    const timestamp = new Date()
      .toISOString()
      .replace(/[:.]/g, "-")
      .slice(0, 19); // e.g. 2026-04-16T05-45-12
    backupPath = `${flagsPath}.${timestamp}.bak`;
    await fs.copyFile(flagsPath, backupPath);
  } catch {
    // No existing file — skip backup
  }

  // Overwrite with bundled version
  await fs.copyFile(bundledPath, flagsPath);

  // Report
  console.log(chalk.cyan.bold(`\nSuperFlag v${VERSION} - Update`));
  console.log(chalk.cyan("============================================================\n"));
  if (backupPath) {
    console.log(chalk.yellow(`✓ Backup created: ${backupPath}`));
  } else {
    console.log(chalk.gray("  No existing flags.yaml — fresh install."));
  }
  console.log(chalk.green(`✓ Updated:       ${flagsPath}`));
  console.log(chalk.gray(`  Source:        ${bundledPath}\n`));
  console.log(chalk.yellow("⚠ Restart your MCP client (Claude Code/Gemini CLI) to reload flags."));
}

export function buildHookCommand(
  hookPath: string,
  platform: NodeJS.Platform = process.platform
): string {
  const executable = platform === "win32" ? "python" : "python3";
  return `${executable} "${hookPath}"`;
}

async function unregisterHookFromSettings(): Promise<boolean> {
  const settingsPath = path.join(os.homedir(), ".claude", "settings.json");

  try {
    const settingsContent = await fs.readFile(settingsPath, 'utf-8');
    const settings = JSON.parse(settingsContent);

    if (!settings.hooks || !settings.hooks.UserPromptSubmit) {
      return false; // No hooks to remove
    }

    const initialLength = settings.hooks.UserPromptSubmit.length;

    // Remove SuperFlag hook
    settings.hooks.UserPromptSubmit = settings.hooks.UserPromptSubmit.filter((h: any) => {
      if (h.hooks && h.hooks.some((hook: any) =>
        hook.command && hook.command.includes("superflag.py"))) return false;
      return true;
    });

    if (settings.hooks.UserPromptSubmit.length === initialLength) {
      return false; // Nothing was removed
    }

    // Save updated settings
    await fs.writeFile(settingsPath, JSON.stringify(settings, null, 2), 'utf-8');
    return true;
  } catch (error) {
    return false;
  }
}

async function registerHookInSettings(): Promise<boolean> {
  const settingsPath = path.join(os.homedir(), ".claude", "settings.json");
  const hookPath = path.join(os.homedir(), ".claude", "hooks", "superflag.py");

  try {
    // Read existing settings or create new
    let settings: any = {};
    try {
      const settingsContent = await fs.readFile(settingsPath, 'utf-8');
      settings = JSON.parse(settingsContent);
    } catch {
      // Create new settings if doesn't exist
      settings = { hooks: { UserPromptSubmit: [] } };
    }

    // Ensure hooks structure exists
    if (!settings.hooks) {
      settings.hooks = {};
    }
    if (!settings.hooks.UserPromptSubmit) {
      settings.hooks.UserPromptSubmit = [];
    }

    // Check if hook already exists
    const hookCommand = buildHookCommand(hookPath);
    const existingHook = settings.hooks.UserPromptSubmit.find((h: any) =>
      h.hooks && h.hooks.some((hook: any) => hook.command === hookCommand)
    );

    if (existingHook) {
      return false; // Already registered
    }

    // Upgrade legacy superflag.py hook command (e.g. `python "..."` on Linux/WSL)
    let updatedExisting = false;
    for (const entry of settings.hooks.UserPromptSubmit) {
      if (!entry.hooks) continue;
      for (const hook of entry.hooks) {
        if (hook.command && hook.command.includes("superflag.py")) {
          hook.command = hookCommand;
          updatedExisting = true;
        }
      }
    }

    if (!updatedExisting) {
      // Add hook (matching Python format exactly)
      settings.hooks.UserPromptSubmit.push({
        matcher: "",
        hooks: [{
          type: "command",
          command: hookCommand
        }]
      });
    }

    // Save settings
    await fs.writeFile(settingsPath, JSON.stringify(settings, null, 2), 'utf-8');
    return true;
  } catch (error) {
    return false;
  }
}

async function setupPythonHooks(): Promise<boolean> {
  const hooksDir = path.join(os.homedir(), ".claude", "hooks");

  try {
    await fs.mkdir(hooksDir, { recursive: true });

    const hookPath = path.join(hooksDir, "superflag.py");

    // Check if already exists
    try {
      await fs.access(hookPath);
      return false; // Already exists
    } catch {
      // Copy the actual hook file from hooks directory
      const sourceHookPath = path.join(__dirname, '..', 'hooks', 'superflag.py');
      try {
        const hookContent = await fs.readFile(sourceHookPath, 'utf-8');
        await fs.writeFile(hookPath, hookContent, "utf-8");
        if (process.platform !== "win32") {
          await fs.chmod(hookPath, 0o755);
        }
        return true;
      } catch {
        // Fallback to simple hook if source file not found
        await fs.writeFile(hookPath, getPythonHookContent(), "utf-8");
        if (process.platform !== "win32") {
          await fs.chmod(hookPath, 0o755);
        }
        return true;
      }
    }
  } catch {
    return false;
  }
}

async function removeFile(filePath: string): Promise<boolean> {
  try {
    await fs.unlink(filePath);
    return true;
  } catch {
    return false;
  }
}

function displayResults(tasks: InstallationTask[]): void {
  console.log(chalk.blue("\n📋 Summary:"));
  console.log("─".repeat(60));

  for (const task of tasks) {
    const symbol =
      task.status === "OK"
        ? chalk.green("✓")
        : task.status === "SKIP"
        ? chalk.gray("○")
        : chalk.red("✗");

    const statusColor =
      task.status === "OK"
        ? chalk.green
        : task.status === "SKIP"
        ? chalk.gray
        : chalk.red;

    console.log(
      `${symbol} ${task.name.padEnd(20)} ${statusColor(
        `[${task.status}]`
      )} ${chalk.gray(task.detail)}`
    );
  }
  console.log("─".repeat(60));
}

function getDefaultFlagsYaml(): string {
  // Copy from bundled flags.yaml
  const packageFlagsPath = path.join(__dirname, '..', 'flags.yaml');
  try {
    return fsSync.readFileSync(packageFlagsPath, 'utf-8');
  } catch (error) {
    throw new Error('Cannot find bundled flags.yaml. Package installation is corrupted.');
  }
}

function getSuperflagMdContent(): string {
  // Read SUPERFLAG.md from the package root
  const superflagPath = path.join(__dirname, "..", "SUPERFLAG.md");
  try {
    return fsSync.readFileSync(superflagPath, "utf-8");
  } catch {
    throw new Error(`SUPERFLAG.md not found at ${superflagPath}`);
  }
}

function getPythonHookContent(): string {
  return `#!/usr/bin/env python3
"""SuperFlag Claude Code Hook - TypeScript Edition Bridge"""

import sys
import json
import re

def main():
    try:
        user_input = sys.stdin.read()

        # Detect flags in user input
        flags = re.findall(r'--\\w+', user_input)

        if flags:
            # Output hook message for Claude Code
            message = {
                "type": "system",
                "message": f"Flags detected: {', '.join(flags)}\\n" +
                          "Execute: get_directives(" + str(flags) + ") for systematic implementation."
            }
            print(json.dumps(message))
            return 0

    except Exception:
        pass

    return 1

if __name__ == "__main__":
    sys.exit(main())
`;
}

// =====================================================
// MCP Auto-Registration Functions
// =====================================================

async function registerMcpServer(platform: Platform): Promise<InstallationTask> {
  try {
    switch (platform.name) {
      case "Claude Code":
        return await registerClaudeCodeMcp();
      case "Gemini CLI":
        return await registerGeminiMcp();
      case "Continue":
        return await registerContinueMcp();
      default:
        return {
          name: `${platform.name} MCP`,
          status: "SKIP",
          detail: "Not supported"
        };
    }
  } catch (error) {
    return {
      name: `${platform.name} MCP`,
      status: "FAIL",
      detail: error instanceof Error ? error.message : "Unknown error"
    };
  }
}

async function unregisterMcpServer(platform: Platform): Promise<InstallationTask> {
  try {
    switch (platform.name) {
      case "Claude Code":
        return await unregisterClaudeCodeMcp();
      case "Gemini CLI":
        return await unregisterGeminiMcp();
      case "Continue":
        return await unregisterContinueMcp();
      default:
        return {
          name: `${platform.name} MCP`,
          status: "SKIP",
          detail: "Not supported"
        };
    }
  } catch (error) {
    return {
      name: `${platform.name} MCP`,
      status: "FAIL",
      detail: error instanceof Error ? error.message : "Unknown error"
    };
  }
}

// Claude Code MCP Registration
async function registerClaudeCodeMcp(): Promise<InstallationTask> {
  const configPath = path.join(os.homedir(), ".claude.json");

  try {
    let config: any = {};

    // Read existing config
    try {
      const content = await fs.readFile(configPath, "utf-8");
      config = JSON.parse(content);
    } catch {
      // File doesn't exist, create new config
      config = {};
    }

    // Ensure mcpServers section exists
    if (!config.mcpServers) {
      config.mcpServers = {};
    }

    // Add SuperFlag MCP server
    config.mcpServers.superflag = {
      type: "stdio",
      command: "npx",
      args: ["@superclaude-org/superflag@latest"],
      env: {}
    };

    // Write back to file
    await fs.writeFile(configPath, JSON.stringify(config, null, 2) + "\n");

    return {
      name: "Claude Code MCP",
      status: "OK",
      detail: "Registered"
    };
  } catch (error) {
    return {
      name: "Claude Code MCP",
      status: "FAIL",
      detail: error instanceof Error ? error.message : "Unknown error"
    };
  }
}

async function unregisterClaudeCodeMcp(): Promise<InstallationTask> {
  const configPath = path.join(os.homedir(), ".claude.json");

  try {
    const content = await fs.readFile(configPath, "utf-8");
    const config = JSON.parse(content);

    if (config.mcpServers && config.mcpServers.superflag) {
      delete config.mcpServers.superflag;
      await fs.writeFile(configPath, JSON.stringify(config, null, 2) + "\n");

      return {
        name: "Claude Code MCP",
        status: "OK",
        detail: "Unregistered"
      };
    }

    return {
      name: "Claude Code MCP",
      status: "SKIP",
      detail: "Not found"
    };
  } catch {
    return {
      name: "Claude Code MCP",
      status: "SKIP",
      detail: "Config not found"
    };
  }
}

// Gemini CLI MCP Registration
async function registerGeminiMcp(): Promise<InstallationTask> {
  const configPath = path.join(os.homedir(), ".gemini", "settings.json");

  try {
    // Ensure directory exists
    await fs.mkdir(path.dirname(configPath), { recursive: true });

    let config: any = {};

    // Read existing config
    try {
      const content = await fs.readFile(configPath, "utf-8");
      config = JSON.parse(content);
    } catch {
      // File doesn't exist, create new config
      config = {};
    }

    // Ensure mcpServers section exists
    if (!config.mcpServers) {
      config.mcpServers = {};
    }

    // Add SuperFlag MCP server
    config.mcpServers.superflag = {
      type: "stdio",
      command: "npx",
      args: ["@superclaude-org/superflag@latest"],
      env: {}
    };

    // Write back to file
    await fs.writeFile(configPath, JSON.stringify(config, null, 2) + "\n");

    return {
      name: "Gemini CLI MCP",
      status: "OK",
      detail: "Registered"
    };
  } catch (error) {
    return {
      name: "Gemini CLI MCP",
      status: "FAIL",
      detail: error instanceof Error ? error.message : "Unknown error"
    };
  }
}

async function unregisterGeminiMcp(): Promise<InstallationTask> {
  const configPath = path.join(os.homedir(), ".gemini", "settings.json");

  try {
    const content = await fs.readFile(configPath, "utf-8");
    const config = JSON.parse(content);

    if (config.mcpServers && config.mcpServers.superflag) {
      delete config.mcpServers.superflag;
      await fs.writeFile(configPath, JSON.stringify(config, null, 2) + "\n");

      return {
        name: "Gemini CLI MCP",
        status: "OK",
        detail: "Unregistered"
      };
    }

    return {
      name: "Gemini CLI MCP",
      status: "SKIP",
      detail: "Not found"
    };
  } catch {
    return {
      name: "Gemini CLI MCP",
      status: "SKIP",
      detail: "Config not found"
    };
  }
}

// Continue MCP Registration
async function registerContinueMcp(): Promise<InstallationTask> {
  const mcpDir = path.join(os.homedir(), ".continue", "mcpServers");
  const configPath = path.join(mcpDir, "superflag.yaml");

  try {
    // Ensure directory exists
    await fs.mkdir(mcpDir, { recursive: true });

    const mcpConfig = {
      name: "SuperFlag",
      command: "npx",
      args: ["@superclaude-org/superflag@latest"],
      env: {}
    };

    // Write MCP server config
    await fs.writeFile(configPath, yaml.dump(mcpConfig));

    return {
      name: "Continue MCP",
      status: "OK",
      detail: "Registered"
    };
  } catch (error) {
    return {
      name: "Continue MCP",
      status: "FAIL",
      detail: error instanceof Error ? error.message : "Unknown error"
    };
  }
}

async function unregisterContinueMcp(): Promise<InstallationTask> {
  const configPath = path.join(os.homedir(), ".continue", "mcpServers", "superflag.yaml");

  try {
    await fs.unlink(configPath);
    return {
      name: "Continue MCP",
      status: "OK",
      detail: "Unregistered"
    };
  } catch {
    return {
      name: "Continue MCP",
      status: "SKIP",
      detail: "Not found"
    };
  }
}

// Main execution (only for direct execution)
async function main() {
  const args = process.argv.slice(2);
  const command = args[0];
  const commandArgs = args.slice(1);

  await handleCommand(command || "", commandArgs);
}

// Run only if this is the main module (not imported)
if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch(console.error);
}