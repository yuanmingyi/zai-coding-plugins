import { describe, expect, it, vi } from "vitest";
import { createRequire } from "module";
import fs from "fs";
import os from "os";
import path from "path";
import { fileURLToPath } from "url";

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const { main } = require("../cli.js");
const { parseArgv, validateOptions, mergePayload } = require("../core/args.js");
const { optionsFor } = require("../registry.js");
const { processQuotaLimit, usageWindow } = require("../commands/usage.js");
const { CLI_VERSION } = require("../core/version.js");
const { GUIDES, LANGS, guidePath } = require("../commands/skill.js");

function sink() {
  let text = "";
  return {
    write: (chunk) => (text += chunk),
    get text() {
      return text;
    },
  };
}

async function run(argv, { env = {}, fetchImpl } = {}) {
  const stdout = sink();
  const stderr = sink();
  const code = await main(argv, { env, fetchImpl, stdout, stderr });
  let json = null;
  try {
    json = JSON.parse(stdout.text);
  } catch (_) {
    json = null;
  }
  return { code, stdout: stdout.text, stderr: stderr.text, json };
}

const ZHIPU = {
  ANTHROPIC_AUTH_TOKEN: "test-token",
  ANTHROPIC_BASE_URL: "https://open.bigmodel.cn/api/anthropic",
};
const ZAI = {
  ANTHROPIC_AUTH_TOKEN: "test-token",
  ANTHROPIC_BASE_URL: "https://api.z.ai/api/anthropic",
};

function jsonResponse(body, status = 200) {
  return { status, text: async () => JSON.stringify(body) };
}

function deployRun(argv) {
  const spec = optionsFor("deploy run");
  return validateOptions(
    parseArgv(argv, spec, { commandName: "deploy run" }),
    spec,
  );
}

describe("envelope and exit codes", () => {
  it("prints one JSON envelope with version fields", async () => {
    const result = await run(["--version"]);
    expect(result.code).toBe(0);
    expect(result.json).toMatchObject({
      success: true,
      cliVersion: CLI_VERSION,
      schemaVersion: 1,
      command: "version",
      data: { name: "zai-deploy", version: CLI_VERSION },
      warnings: [],
      error: null,
    });
    expect(result.stdout.trim().split("\n")).toHaveLength(1);
  });

  it("returns UNKNOWN_COMMAND with exit 2", async () => {
    const result = await run(["deploy", "nope"]);
    expect(result.code).toBe(2);
    expect(result.json.success).toBe(false);
    expect(result.json.error).toMatchObject({
      code: "UNKNOWN_COMMAND",
      retryable: false,
    });
    expect(result.json.error.hint).toContain("deploy run");
  });

  it("returns INVALID_ARGUMENT with exit 2 for unknown, duplicate and missing-value flags", async () => {
    expect((await run(["usage", "--bogus"])).json.error.code).toBe(
      "INVALID_ARGUMENT",
    );
    expect(
      (await run(["deploy", "status", "--cwd", "/a", "--cwd", "/b"])).code,
    ).toBe(2);
    const missing = await run(["deploy", "status", "--cwd"]);
    expect(missing.code).toBe(2);
    expect(missing.json.error.message).toContain("Missing value for --cwd");
  });

  it("maps missing credentials to exit 3", async () => {
    const result = await run(["usage"], { env: {} });
    expect(result.code).toBe(3);
    expect(result.json.error.code).toBe("AUTH_TOKEN_MISSING");
    const badBase = await run(["usage"], {
      env: {
        ANTHROPIC_AUTH_TOKEN: "t",
        ANTHROPIC_BASE_URL: "https://example.com/api",
      },
    });
    expect(badBase.code).toBe(3);
    expect(badBase.json.error.code).toBe("UNSUPPORTED_BASE_URL");
  });

  it("maps HTTP failures to API_ERROR (exit 4) and fetch failures to NETWORK_ERROR (exit 5)", async () => {
    const api = await run(["usage"], {
      env: ZAI,
      fetchImpl: async () => jsonResponse({ msg: "no" }, 401),
    });
    expect(api.code).toBe(4);
    expect(api.json.error).toMatchObject({
      code: "API_ERROR",
      details: { httpStatus: 401 },
    });

    const network = await run(["usage"], {
      env: ZAI,
      fetchImpl: async () => {
        throw new Error("ECONNRESET");
      },
    });
    expect(network.code).toBe(5);
    expect(network.json.error).toMatchObject({
      code: "NETWORK_ERROR",
      retryable: true,
    });
  });

  it("supports --output text with errors on stderr", async () => {
    const result = await run(["deploy", "nope", "--output", "text"]);
    expect(result.code).toBe(2);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain("error [UNKNOWN_COMMAND]");
  });

  it("describes every command through schema and --help", async () => {
    const all = await run(["schema"]);
    expect(all.json.data.exitCodes).toHaveProperty("6");
    expect(all.json.data.commands.map((c) => c.command)).toContain(
      "deploy run",
    );
    const help = await run(["deploy", "run", "--help"]);
    const flags = help.json.data.options.map((o) => o.flag);
    expect(flags).toEqual(
      expect.arrayContaining([
        "--cwd",
        "--publicAccess",
        "--output-dir",
        "--dry-run",
      ]),
    );
  });
});

describe("usage", () => {
  it("queries the three monitor endpoints with the raw token and renames quota fields", async () => {
    const calls = [];
    const fetchImpl = async (url, init) => {
      calls.push({ url, init });
      if (url.includes("quota/limit")) {
        return jsonResponse({
          data: {
            limits: [
              { type: "TOKENS_LIMIT", percentage: 12 },
              {
                type: "TIME_LIMIT",
                percentage: 3,
                currentValue: 3,
                usage: 100,
                usageDetails: [],
              },
            ],
          },
        });
      }
      return jsonResponse({ data: { url } });
    };
    const result = await run(["usage"], { env: ZHIPU, fetchImpl });
    expect(result.code).toBe(0);
    expect(result.json.platform).toBe("ZHIPU");
    expect(calls.map((c) => new URL(c.url).pathname)).toEqual([
      "/api/monitor/usage/model-usage",
      "/api/monitor/usage/tool-usage",
      "/api/monitor/usage/quota/limit",
    ]);
    expect(calls[0].url).toContain("startTime=");
    expect(calls[2].url).not.toContain("startTime=");
    expect(calls[0].init.headers.Authorization).toBe("test-token");
    expect(result.json.data.quotaLimit.limits[1]).toEqual({
      type: "MCP usage(1 Month)",
      percentage: 3,
      currentUsage: 3,
      total: 100,
      usageDetails: [],
    });
  });

  it("keeps only the requested --fields in data", async () => {
    const fetchImpl = async () => jsonResponse({ data: { limits: [] } });
    const result = await run(
      ["usage", "--fields", "quotaLimit.limits,window"],
      { env: ZAI, fetchImpl },
    );
    expect(Object.keys(result.json.data).sort()).toEqual([
      "quotaLimit",
      "window",
    ]);
  });

  it("computes the window from yesterday's current hour to the end of this hour", () => {
    expect(usageWindow(new Date(2026, 0, 1, 9, 30))).toEqual({
      startTime: "2025-12-31 09:00:00",
      endTime: "2026-01-01 09:59:59",
    });
    expect(processQuotaLimit({ limits: [{ type: "OTHER", x: 1 }] })).toEqual({
      limits: [{ type: "OTHER", x: 1 }],
    });
  });
});

describe("--dry-run", () => {
  it("feedback submit validates without calling the API and redacts the token", async () => {
    const fetchImpl = vi.fn();
    const result = await run(
      [
        "feedback",
        "submit",
        "--feedback",
        "broken",
        "--context",
        "line1\nline2",
        "--code_type",
        "js",
        "--dry-run",
      ],
      { env: ZHIPU, fetchImpl },
    );
    expect(result.code).toBe(0);
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(result.json).toMatchObject({ dryRun: true, platform: "ZHIPU" });
    expect(result.json.data.request).toMatchObject({
      method: "POST",
      url: "https://open.bigmodel.cn/api/monitor/feedback/case",
      headers: { Authorization: "[REDACTED]" },
      body: {
        feedback: "broken",
        context: "line1\nline2",
        codeType: "js",
        happenedTime: "",
        requestId: "",
      },
    });
    expect(result.stdout).not.toContain("test-token");
  });

  it("feedback submit posts the same body when not a dry run", async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({ code: 200, success: true }),
    );
    const result = await run(
      ["feedback", "submit", "--feedback", "f", "--context", "c"],
      { env: ZAI, fetchImpl },
    );
    expect(result.code).toBe(0);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe("https://api.z.ai/api/monitor/feedback/case");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({
      feedback: "f",
      context: "c",
      codeType: "",
      happenedTime: "",
      requestId: "",
    });
  });

  it.each([
    [["deploy", "run", "--cwd", os.tmpdir(), "--publicAccess"]],
    [["deploy", "delete", "--projectId", "p-1"]],
    [["deploy", "db-sync", "--cwd", os.tmpdir(), "--confirm"]],
  ])("deploy %j makes no changes with --dry-run", async (argv) => {
    const fetchImpl = vi.fn();
    const result = await run([...argv, "--dry-run"], {
      env: { ZAI_API_TOKEN: "secret" },
      fetchImpl,
    });
    expect(result.code).toBe(0);
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(result.json).toMatchObject({
      success: true,
      dryRun: true,
      data: { tokenConfigured: true },
    });
    expect(result.stdout).not.toContain("secret");
  });

  it("rejects --dry-run on read-only commands", async () => {
    expect((await run(["deploy", "status", "--dry-run"])).json.error.code).toBe(
      "INVALID_ARGUMENT",
    );
  });
});

describe("input hardening", () => {
  it("rejects control characters except newline/tab in free text", async () => {
    const esc = await run(
      [
        "feedback",
        "submit",
        "--feedback",
        "a\u001b[31m",
        "--context",
        "c",
        "--dry-run",
      ],
      { env: ZAI },
    );
    expect(esc.code).toBe(2);
    expect(esc.json.error.message).toContain("control characters");
    expect(
      (await run(["deploy", "run", "--appName", "a\nb", "--dry-run"])).code,
    ).toBe(2);
  });

  it("rejects resource IDs with query strings, fragments, encodings or paths", async () => {
    for (const id of ["abc?fields=name", "abc#x", "%2e%2e", "../x", "a b"]) {
      const result = await run([
        "deploy",
        "delete",
        "--projectId",
        id,
        "--dry-run",
      ]);
      expect(result.code, id).toBe(2);
      expect(result.json.error.code).toBe("INVALID_ARGUMENT");
    }
  });

  it("rejects percent-encoded path traversal and invalid enums", async () => {
    expect(
      (await run(["deploy", "run", "--path", "%2e%2e/secret", "--dry-run"]))
        .code,
    ).toBe(2);
    const legacyOutput = await run([
      "deploy",
      "run",
      "--output",
      "dist",
      "--dry-run",
    ]);
    expect(legacyOutput.code).toBe(2);
    expect(legacyOutput.json.error.hint).toContain("--output-dir");
    expect(
      (await run(["deploy", "run", "--databaseSync", "yolo", "--dry-run"]))
        .code,
    ).toBe(2);
  });

  it("requires required options", async () => {
    const result = await run(["feedback", "submit", "--feedback", "x"], {
      env: ZAI,
    });
    expect(result.code).toBe(2);
    expect(result.json.error.message).toContain("--context");
  });
});

describe("deploy run argument parsing (ported from plugin-cli tests)", () => {
  it("parses public access as an explicit boolean flag", () => {
    expect(
      deployRun(["--cwd", "/tmp/demo", "--appName", "demo-app"]),
    ).toMatchObject({
      cwd: "/tmp/demo",
      appName: "demo-app",
      publicAccess: false,
    });
    expect(deployRun(["--cwd", "/tmp/demo", "--publicAccess"])).toMatchObject({
      publicAccess: true,
    });
  });

  it("does not treat a value-flag argument as a boolean flag", () => {
    expect(deployRun(["--appName", "--publicAccess"])).toMatchObject({
      appName: "--publicAccess",
      publicAccess: false,
    });
    expect(deployRun(["--path", "--publicAccess"])).toMatchObject({
      path: "--publicAccess",
      publicAccess: false,
    });
    expect(deployRun(["--appName", "--databaseSyncConfirm"])).toMatchObject({
      appName: "--databaseSyncConfirm",
      databaseSyncConfirm: false,
    });
    expect(
      deployRun(["--appName", "demo", "--databaseSyncConfirm"]),
    ).toMatchObject({
      appName: "demo",
      databaseSyncConfirm: true,
    });
  });

  it("returns null for absent value flags and rejects a trailing value flag", () => {
    expect(deployRun([])).toMatchObject({
      appName: null,
      cwd: null,
      publicAccess: false,
    });
    expect(() => deployRun(["--appName"])).toThrow(
      /Missing value for --appName/,
    );
  });

  it("accepts kebab-case aliases, --flag=value and a JSON payload", () => {
    expect(
      deployRun(["--app-name=demo", "--output-dir", "dist"]),
    ).toMatchObject({ appName: "demo", outputDir: "dist" });
    const spec = optionsFor("deploy run");
    const parsed = parseArgv(
      [
        "--payload",
        '{"appName":"demo","publicAccess":true,"pollIntervalMs":5}',
      ],
      spec,
      {},
    );
    expect(
      validateOptions(mergePayload(parsed, spec, "deploy run"), spec),
    ).toMatchObject({
      appName: "demo",
      publicAccess: true,
      pollIntervalMs: 5,
    });
    expect(() =>
      mergePayload(
        parseArgv(["--payload", '{"nope":1}'], spec, {}),
        spec,
        "deploy run",
      ),
    ).toThrow(/Unknown payload field/);
    expect(() =>
      mergePayload(
        parseArgv(["--appName", "a", "--payload", '{"appName":"b"}'], spec, {}),
        spec,
        "deploy run",
      ),
    ).toThrow(/conflicts/);
  });
});

describe("skill print", () => {
  it("prints the versioned guide as Markdown with the CLI path filled in", async () => {
    const result = await run([
      "skill",
      "print",
      "status-skill",
      "--lang",
      "en",
      "--expect-version",
      CLI_VERSION,
    ]);
    expect(result.code).toBe(0);
    expect(
      result.stdout.startsWith(
        `<!-- zai-deploy@${CLI_VERSION} guide=status-skill lang=en -->`,
      ),
    ).toBe(true);
    expect(result.stdout).not.toContain("{{zai-deploy}}");
    expect(result.stdout).toMatch(
      /node ".*bin[\\/]zai-deploy\.js" deploy status/,
    );
    expect(result.stderr).toBe("");
  });

  it("warns with a banner and stderr message on a version mismatch", async () => {
    const result = await run([
      "skill",
      "print",
      "deploy-arbitrary",
      "--lang",
      "en",
      "--expect-version",
      "0.0.1",
    ]);
    expect(result.code).toBe(0);
    expect(result.stdout).toMatch(
      /^> \*\*zai-deploy version mismatch:\*\* the caller expects zai-deploy 0\.0\.1/,
    );
    expect(result.stdout).toContain("glm-plan-deploy plugin");
    expect(result.stderr).toContain("warning: Stub expects zai-deploy 0.0.1");
  });

  it("fails with VERSION_MISMATCH (exit 6) in strict mode", async () => {
    const result = await run([
      "skill",
      "print",
      "db-sync",
      "--expect-version",
      "0.0.1",
      "--strict",
    ]);
    expect(result.code).toBe(6);
    expect(result.json.error).toMatchObject({
      code: "VERSION_MISMATCH",
      details: { expected: "0.0.1", actual: CLI_VERSION },
    });
  });

  it("chooses zh-CN for ZHIPU, en otherwise, and honours ZAI_DEPLOY_LANG", async () => {
    expect(
      (await run(["skill", "print", "usage-query-agent"], { env: ZHIPU }))
        .stdout,
    ).toContain("lang=zh-CN");
    expect(
      (await run(["skill", "print", "usage-query-agent"], { env: ZAI })).stdout,
    ).toContain("lang=en");
    expect(
      (
        await run(["skill", "print", "usage-query-agent"], {
          env: { ...ZHIPU, ZAI_DEPLOY_LANG: "en" },
        })
      ).stdout,
    ).toContain("lang=en");
  });

  it("wraps the guide in the envelope with --output json and rejects unknown guides", async () => {
    const result = await run([
      "skill",
      "print",
      "db-status",
      "--output",
      "json",
      "--lang",
      "zh-CN",
    ]);
    expect(result.json.data).toMatchObject({
      name: "db-status",
      kind: "agent",
      plugin: "glm-plan-deploy",
      lang: "zh-CN",
    });
    const missing = await run(["skill", "print", "nope"]);
    expect(missing.code).toBe(2);
    expect(missing.json.error.code).toBe("SKILL_NOT_FOUND");
  });

  it("lists every bundled guide in both languages", async () => {
    const result = await run(["skill", "list"]);
    expect(result.json.data.guides).toHaveLength(GUIDES.length);
    for (const guide of GUIDES) {
      for (const lang of LANGS) {
        expect(
          fs.existsSync(guidePath(guide.name, lang)),
          `${lang}/${guide.name}`,
        ).toBe(true);
        const text = fs.readFileSync(guidePath(guide.name, lang), "utf8");
        expect(text, `${lang}/${guide.name}`).not.toMatch(
          /plugin-cli\.js|query-usage\.mjs|submit-feedback\.mjs|--json\b/,
        );
      }
    }
  });
});

describe("version guard", () => {
  const repoRoot = path.resolve(__dirname, "..", "..", "..", "..");

  it("keeps plugin versions and stubs on the CLI version", () => {
    for (const guide of GUIDES) {
      const stub = fs.readFileSync(
        path.join(repoRoot, "plugins", guide.plugin, guide.stub),
        "utf8",
      );
      expect(stub, guide.stub).toContain(
        `requires-zai-deploy: "${CLI_VERSION}"`,
      );
      expect(stub, guide.stub).toContain(
        `node "\${CLAUDE_PLUGIN_ROOT}/cli/bin/zai-deploy.js" skill print ${guide.name} --expect-version ${CLI_VERSION}`,
      );
    }
    for (const plugin of new Set(GUIDES.map((g) => g.plugin))) {
      const manifest = JSON.parse(
        fs.readFileSync(
          path.join(
            repoRoot,
            "plugins",
            plugin,
            ".claude-plugin",
            "plugin.json",
          ),
          "utf8",
        ),
      );
      expect(manifest.version, plugin).toBe(CLI_VERSION);
    }
  });
});
