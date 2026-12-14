"use strict";

const fs = require("fs");
const path = require("path");

const { CliError } = require("../core/errors");
const { resolveDefaultLang } = require("../core/platform");
const { CLI_NAME, CLI_VERSION } = require("../core/version");

const GUIDES_DIR = path.join(__dirname, "..", "..", "guides");
const BIN_PATH = path.join(__dirname, "..", "..", "bin", "zai-deploy.js");
const LANGS = ["en", "zh-CN"];

// Every guide the plugins load through a stub. `plugin` is the plugin whose
// SKILL.md / agents/*.md stub prints it; `stub` is that stub's path inside
// the plugin.
const GUIDES = [
  {
    name: "usage-query-skill",
    kind: "skill",
    plugin: "glm-plan-usage",
    stub: "skills/usage-query-skill/SKILL.md",
  },
  {
    name: "usage-query-agent",
    kind: "agent",
    plugin: "glm-plan-usage",
    stub: "agents/usage-query-agent.md",
  },
  {
    name: "case-feedback-skill",
    kind: "skill",
    plugin: "glm-plan-bug",
    stub: "skills/case-feedback-skill/SKILL.md",
  },
  {
    name: "case-feedback-agent",
    kind: "agent",
    plugin: "glm-plan-bug",
    stub: "agents/case-feedback-agent.md",
  },
  {
    name: "status-skill",
    kind: "skill",
    plugin: "glm-plan-deploy",
    stub: "skills/status-skill/SKILL.md",
  },
  {
    name: "delete-project-skill",
    kind: "skill",
    plugin: "glm-plan-deploy",
    stub: "skills/delete-project-skill/SKILL.md",
  },
  {
    name: "deploy-arbitrary",
    kind: "agent",
    plugin: "glm-plan-deploy",
    stub: "agents/deploy-arbitrary.md",
  },
  {
    name: "db-status",
    kind: "agent",
    plugin: "glm-plan-deploy",
    stub: "agents/db-status.md",
  },
  {
    name: "db-sync",
    kind: "agent",
    plugin: "glm-plan-deploy",
    stub: "agents/db-sync.md",
  },
];

function guidePath(name, lang) {
  return path.join(GUIDES_DIR, lang, `${name}.md`);
}

function cliInvocation(binPath = BIN_PATH) {
  return `node "${binPath}"`;
}

// Guides reference the CLI as {{zai-deploy}}. It is replaced with the
// absolute path of the CLI that prints the guide, because the
// CLAUDE_PLUGIN_ROOT environment variable is not available inside Bash.
function renderGuide(name, lang, options = {}) {
  const entry = GUIDES.find((guide) => guide.name === name);
  if (!entry) {
    throw new CliError(
      "SKILL_NOT_FOUND",
      `Unknown skill or agent guide: ${name}`,
      {
        hint: "Run: zai-deploy skill list",
      },
    );
  }
  const file = guidePath(name, lang);
  if (!fs.existsSync(file)) {
    throw new CliError(
      "SKILL_NOT_FOUND",
      `Guide ${name} has no ${lang} version`,
    );
  }
  const body = fs
    .readFileSync(file, "utf8")
    .split("{{zai-deploy}}")
    .join(cliInvocation(options.binPath));
  const header = `<!-- ${CLI_NAME}@${CLI_VERSION} guide=${name} lang=${lang} -->`;
  return { entry, content: `${header}\n${body}` };
}

function mismatchBanner(expected, lang, plugin) {
  if (lang === "zh-CN") {
    return (
      `> **${CLI_NAME} 版本不一致：** 调用方声明需要 ${CLI_NAME} ${expected}，` +
      `但当前 CLI 版本为 ${CLI_VERSION}。以下说明与当前 CLI 一致，请照此执行，` +
      `并提示用户更新或重新安装 ${plugin} 插件。\n\n`
    );
  }
  return (
    `> **${CLI_NAME} version mismatch:** the caller expects ${CLI_NAME} ${expected}, ` +
    `but this CLI is ${CLI_VERSION}. The instructions below match this CLI; ` +
    `follow them and tell the user to update or reinstall the ${plugin} plugin.\n\n`
  );
}

function runSkillList() {
  return {
    success: true,
    data: {
      guides: GUIDES.map((guide) => ({
        name: guide.name,
        kind: guide.kind,
        plugin: guide.plugin,
        langs: LANGS.filter((lang) =>
          fs.existsSync(guidePath(guide.name, lang)),
        ),
        version: CLI_VERSION,
      })),
    },
  };
}

function runSkillPrint(options, runtime = {}) {
  const lang = options.lang || resolveDefaultLang(runtime.env);
  const { entry, content } = renderGuide(options.name, lang, runtime);
  const warnings = [];
  let banner = "";
  if (options.expectVersion && options.expectVersion !== CLI_VERSION) {
    const message = `Stub expects ${CLI_NAME} ${options.expectVersion}, but this CLI is ${CLI_VERSION}; update or reinstall the ${entry.plugin} plugin.`;
    if (options.strict) {
      throw new CliError("VERSION_MISMATCH", message, {
        details: { expected: options.expectVersion, actual: CLI_VERSION },
      });
    }
    warnings.push(message);
    banner = mismatchBanner(options.expectVersion, lang, entry.plugin);
  }
  return {
    success: true,
    warnings,
    data: {
      name: entry.name,
      kind: entry.kind,
      plugin: entry.plugin,
      lang,
      version: CLI_VERSION,
      content: banner + content,
    },
    // Raw Markdown is the default output for skill print.
    rawOutput: banner + content,
  };
}

module.exports = {
  GUIDES,
  GUIDES_DIR,
  LANGS,
  guidePath,
  renderGuide,
  runSkillList,
  runSkillPrint,
};
