import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

import { describe, expect, it } from "vitest";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const cliRoot = path.resolve(__dirname, "..", "..");
const pluginRoot = path.resolve(
  cliRoot,
  "..",
  "..",
  "plugins",
  "glm-plan-deploy",
);

// Agent prompts live in the CLI's versioned guides; the plugin keeps only a
// stub that prints them. Commands and README stay in the plugin.
function readPluginFile(relativePath) {
  const agent = relativePath.match(/^agents\/(.+)\.md$/);
  const file = agent
    ? path.join(cliRoot, "guides", "en", `${agent[1]}.md`)
    : path.join(pluginRoot, relativePath);
  return fs.readFileSync(file, "utf8");
}

function readStub(relativePath) {
  return fs.readFileSync(path.join(pluginRoot, relativePath), "utf8");
}

describe("deploy-arbitrary scripted contract docs", () => {
  it("invokes the consolidated CLI command with absolute --cwd in agent + command + README", () => {
    const orchestrator = readPluginFile("agents/deploy-arbitrary.md");
    const commandDoc = readPluginFile("commands/deploy-arbitrary.md");
    const readme = readPluginFile("README.md");

    expect(orchestrator).toContain(
      '{{zai-deploy}} deploy run \\\n  --cwd "${TARGET_PROJECT_DIR}"',
    );
    expect(commandDoc).toContain(
      "The plugin CLI is invoked via `${PLUGIN_ROOT}/cli/bin/zai-deploy.js`",
    );
    expect(readme).toContain('deploy run --cwd "${TARGET_PROJECT_DIR}"');
  });

  it("keeps the plugin agent file as a versioned stub that prints the guide", () => {
    const stub = readStub("agents/deploy-arbitrary.md");
    expect(stub).toContain(
      'node "${CLAUDE_PLUGIN_ROOT}/cli/bin/zai-deploy.js" skill print deploy-arbitrary --expect-version',
    );
    expect(stub).toMatch(/requires-zai-deploy: "\d+\.\d+\.\d+"/);
  });

  it("resolves plugin paths from $CLAUDE_PLUGIN_ROOT (no REPO_ROOT, no project-relative paths)", () => {
    const orchestrator = readPluginFile("agents/deploy-arbitrary.md");
    const commandDoc = readPluginFile("commands/deploy-arbitrary.md");
    const combined = [orchestrator, commandDoc].join("\n");

    expect(commandDoc).toContain("$CLAUDE_PLUGIN_ROOT");
    expect(combined).not.toContain("REPO_ROOT");
    expect(combined).not.toContain("plugin-cli.js");
    expect(combined).not.toContain(
      "node plugins/glm-plan-deploy/cli/bin/zai-deploy.js",
    );
  });

  it("does not require the agent to capture or forward SESSION_STARTED_AT_MS / --agentStartedAtMs", () => {
    const orchestrator = readPluginFile("agents/deploy-arbitrary.md");
    const commandDoc = readPluginFile("commands/deploy-arbitrary.md");
    const combined = [orchestrator, commandDoc].join("\n");

    expect(combined).not.toContain("SESSION_STARTED_AT_MS");
    expect(combined).not.toContain("--agentStartedAtMs");
    expect(combined).not.toContain("AGENT_STARTED_AT_MS");
  });

  it("does not advertise previous-attempts forwarding or outside-script timing rows", () => {
    const orchestrator = readPluginFile("agents/deploy-arbitrary.md");
    const commandDoc = readPluginFile("commands/deploy-arbitrary.md");
    const combined = [orchestrator, commandDoc].join("\n");

    expect(combined).not.toContain("--previousAttempts");
    expect(combined).not.toContain("Outside Scripts");
    expect(combined).not.toContain("Previous Failed Attempts");
    expect(combined).not.toContain("LLM Reasoning");
    expect(combined).not.toContain("Tool Calling");
  });

  it("keeps the supporting-doc directory deleted; the agent prompt is self-contained", () => {
    const supportingDir = path.join(pluginRoot, "agents", "deploy-arbitrary");
    expect(fs.existsSync(supportingDir)).toBe(false);
  });

  it("keeps lifecycle command literals out of deploy-arbitrary prompts", () => {
    const deployPromptDocs = [
      "agents/deploy-arbitrary.md",
      "commands/deploy-arbitrary.md",
    ]
      .map(readPluginFile)
      .join("\n");
    const commandDoc = readPluginFile("commands/deploy-arbitrary.md");

    expect(deployPromptDocs).not.toMatch(
      /\/(?:glm-plan-deploy:)?(?:init|destroy)\b/,
    );
    expect(commandDoc).toContain(
      "Environment lifecycle operations are out of scope for this command",
    );
  });

  it("forbids plugin maintenance, repo test commands, and source edits during a deploy", () => {
    const orchestrator = readPluginFile("agents/deploy-arbitrary.md");

    expect(orchestrator).toContain(
      "Do not modify files under `${PLUGIN_ROOT}`",
    );
    expect(orchestrator).toContain("Do not modify user source");
    expect(orchestrator).toMatch(/Do not run `docker build`, `npm test`/);
    expect(orchestrator).toMatch(
      /Do not probe the remote API with `curl`, `node -e`/,
    );
  });

  it("documents publicAccess as an explicit opt-in for createTask", () => {
    const orchestrator = readPluginFile("agents/deploy-arbitrary.md");
    const commandDoc = readPluginFile("commands/deploy-arbitrary.md");
    const readme = readPluginFile("README.md");
    const combined = [orchestrator, commandDoc, readme].join("\n");

    expect(orchestrator).toContain("PUBLIC_ACCESS_REQUESTED");
    expect(orchestrator).toContain("[--publicAccess]");
    expect(commandDoc).toContain("remove that token from `ENTRY_PATH`");
    expect(commandDoc).toContain("PUBLIC_ACCESS_REQUESTED=<true|false>");
    expect(commandDoc).toContain(
      '`$ARGUMENTS="apps/web --publicAccess"` becomes `ENTRY_PATH=apps/web`',
    );
    expect(commandDoc).toContain(
      "If `ENTRY_PATH` is non-empty after removing `--publicAccess`",
    );
    expect(commandDoc).not.toContain(
      "If `$ARGUMENTS` is non-empty, pass it to the agent as `ENTRY_PATH`",
    );
    expect(combined).toContain("publicAccess: true");
    expect(combined).toContain("supplied `--publicAccess`");
    expect(combined).toContain("Omission preserves the restricted default");
  });

  it("describes only the consolidated helper command; sub-helpers are internal implementation details", () => {
    const orchestrator = readPluginFile("agents/deploy-arbitrary.md");

    expect(orchestrator).not.toContain("prepare-local-arbitrary");
    expect(orchestrator).not.toContain("remote-deploy-arbitrary");
    expect(orchestrator).toContain("Lower-level helper modules");
    expect(orchestrator).toContain("internal implementation details");
  });

  it("documents the three routing branches: success, needsUserInput, retryable failure", () => {
    const orchestrator = readPluginFile("agents/deploy-arbitrary.md");

    expect(orchestrator).toContain("needsUserInput");
    expect(orchestrator).toContain('stage: "analyze"');
    expect(orchestrator).toContain('stage: "validateBuild"');
    expect(orchestrator).toContain("classification.retryable === true");
    expect(orchestrator).toContain("finalReport");
  });
});
