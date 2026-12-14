#!/usr/bin/env node
// Keep the bundled zai-deploy CLI, plugin versions and skill/agent stubs in
// step with packages/zai-deploy-cli (the single source of truth).
//
//   node scripts/sync-cli.mjs           copy the CLI into plugins/<p>/cli/ and
//                                       rewrite versions in plugin.json + stubs
//   node scripts/sync-cli.mjs --check   verify only; exit 1 on any drift

import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const cliRoot = path.join(repoRoot, "packages", "zai-deploy-cli");
const pluginsRoot = path.join(repoRoot, "plugins");
const check = process.argv.includes("--check");

const { version } = JSON.parse(fs.readFileSync(path.join(cliRoot, "package.json"), "utf8"));
const { GUIDES, LANGS } = require(path.join(cliRoot, "src", "commands", "skill.js"));

const PLUGINS = ["glm-plan-usage", "glm-plan-bug", "glm-plan-deploy"];
// What ships inside each plugin's cli/ directory.
const INCLUDE = ["package.json", "bin", "src", "lib", "resource", "guides"];
const EXCLUDE = new Set([
  "__tests__",
  "node_modules",
  ".ignore",
  ".DS_Store",
  "runDeployArbitraryAgentHeadlessTest.js",
  "auditDeployArbitraryAgentLog.js",
]);

const problems = [];

function listFiles(dir, base = dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (EXCLUDE.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listFiles(full, base));
    else if (entry.isFile()) out.push(path.relative(base, full));
  }
  return out;
}

function sourceFiles() {
  const files = [];
  for (const item of INCLUDE) {
    const full = path.join(cliRoot, item);
    if (fs.statSync(full).isDirectory()) {
      files.push(...listFiles(full).map((rel) => path.join(item, rel)));
    } else {
      files.push(item);
    }
  }
  return files.sort();
}

function syncBundle(plugin, files) {
  const target = path.join(pluginsRoot, plugin, "cli");
  if (check) {
    const actual = fs.existsSync(target) ? listFiles(target).sort() : [];
    const expected = new Set(files);
    for (const rel of actual) {
      if (!expected.has(rel)) problems.push(`${plugin}/cli/${rel}: not in packages/zai-deploy-cli`);
    }
    for (const rel of files) {
      const dest = path.join(target, rel);
      if (!fs.existsSync(dest)) {
        problems.push(`${plugin}/cli/${rel}: missing`);
      } else if (!fs.readFileSync(dest).equals(fs.readFileSync(path.join(cliRoot, rel)))) {
        problems.push(`${plugin}/cli/${rel}: differs from packages/zai-deploy-cli/${rel}`);
      }
    }
    return;
  }
  fs.rmSync(target, { recursive: true, force: true });
  for (const rel of files) {
    const src = path.join(cliRoot, rel);
    const dest = path.join(target, rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
    fs.chmodSync(dest, fs.statSync(src).mode);
  }
}

function syncText(file, transform, label) {
  const before = fs.readFileSync(file, "utf8");
  const after = transform(before);
  if (before === after) return;
  if (check) problems.push(`${path.relative(repoRoot, file)}: ${label}`);
  else fs.writeFileSync(file, after);
}

function syncPluginVersion(plugin) {
  const file = path.join(pluginsRoot, plugin, ".claude-plugin", "plugin.json");
  syncText(
    file,
    (text) => text.replace(/("version"\s*:\s*")[^"]*(")/, `$1${version}$2`),
    `version is not ${version}`,
  );
}

function syncStub(guide) {
  const file = path.join(pluginsRoot, guide.plugin, guide.stub);
  const rel = path.relative(repoRoot, file);
  if (!fs.existsSync(file)) {
    problems.push(`${rel}: stub for guide ${guide.name} is missing`);
    return;
  }
  syncText(
    file,
    (text) =>
      text
        .replace(/(requires-zai-deploy:\s*")[^"]*(")/, `$1${version}$2`)
        .replace(/(--expect-version\s+)\S+/g, `$1${version}`),
    `stub version is not ${version}`,
  );
  const text = fs.readFileSync(file, "utf8");
  const invocation = `node "\${CLAUDE_PLUGIN_ROOT}/cli/bin/zai-deploy.js" skill print ${guide.name} --expect-version`;
  if (!text.includes(invocation)) problems.push(`${rel}: must run \`${invocation} <version>\``);
  if (!/requires-zai-deploy:/.test(text)) problems.push(`${rel}: missing metadata.requires-zai-deploy`);
}

function checkGuides() {
  for (const guide of GUIDES) {
    for (const lang of LANGS) {
      const file = path.join(cliRoot, "guides", lang, `${guide.name}.md`);
      if (!fs.existsSync(file)) problems.push(`guides/${lang}/${guide.name}.md: missing`);
    }
  }
}

// Plugin docs must not call an unversioned or legacy entry point.
function checkLegacyReferences() {
  const legacy = /plugin-cli\.js|query-usage\.mjs|submit-feedback\.mjs/;
  for (const plugin of PLUGINS) {
    const root = path.join(pluginsRoot, plugin);
    for (const rel of listFiles(root)) {
      if (!rel.endsWith(".md") || /^(?:cli|tests|\.[^/\\]*)[/\\]/.test(rel)) continue;
      const text = fs.readFileSync(path.join(root, rel), "utf8");
      if (legacy.test(text)) problems.push(`plugins/${plugin}/${rel}: references a removed legacy script`);
    }
  }
}

const files = sourceFiles();
for (const plugin of PLUGINS) {
  syncBundle(plugin, files);
  syncPluginVersion(plugin);
}
for (const guide of GUIDES) syncStub(guide);
checkGuides();
checkLegacyReferences();

if (problems.length) {
  console.error(`zai-deploy sync ${check ? "check failed" : "found problems"} (version ${version}):`);
  for (const problem of problems) console.error(`- ${problem}`);
  if (check) console.error("Run: node scripts/sync-cli.mjs");
  process.exit(1);
}
console.log(
  check
    ? `zai-deploy ${version}: bundles, plugin versions and stubs are in sync.`
    : `zai-deploy ${version}: synced ${files.length} files into ${PLUGINS.length} plugins.`,
);
