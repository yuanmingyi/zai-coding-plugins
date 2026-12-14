"use strict";

const {
  mergePayload,
  parseArgv,
  validateOptions,
  flagNamesFor,
} = require("./core/args");
const {
  CliError,
  EXIT_CODES,
  ERROR_EXIT_CODES,
  exitCodeForError,
  toErrorObject,
} = require("./core/errors");
const { detectPlatform } = require("./core/platform");
const { CLI_NAME, CLI_VERSION, SCHEMA_VERSION } = require("./core/version");
const { COMMANDS, COMMAND_GROUPS, optionsFor } = require("./registry");

function versionInfo() {
  return {
    name: CLI_NAME,
    version: CLI_VERSION,
    schemaVersion: SCHEMA_VERSION,
    node: process.version,
  };
}

// Split argv into a registered command name and its arguments.
function resolveCommand(argv) {
  const [first, second] = argv;
  if (!first) {
    throw new CliError("UNKNOWN_COMMAND", "No command given", {
      hint: "Run: zai-deploy schema",
    });
  }
  if (COMMAND_GROUPS[first]) {
    const name = `${first} ${second || ""}`.trim();
    if (!second || !COMMANDS[name]) {
      throw new CliError("UNKNOWN_COMMAND", `Unknown command: ${name}`, {
        hint: `Available: ${COMMAND_GROUPS[first].map((sub) => `${first} ${sub}`).join(", ")}`,
      });
    }
    return { name, args: argv.slice(2) };
  }
  if (!COMMANDS[first]) {
    throw new CliError("UNKNOWN_COMMAND", `Unknown command: ${first}`, {
      hint: "Run: zai-deploy schema",
    });
  }
  return { name: first, args: argv.slice(1) };
}

function describeOption(key, option) {
  const { primary, names } = flagNamesFor(key, option);
  const out = {
    name: key,
    flag: option.positional ? null : primary,
    aliases: option.positional ? [] : names.filter((n) => n !== primary),
    type:
      option.type === "boolean"
        ? "boolean"
        : option.kind === "integer"
          ? "integer"
          : "string",
    required: Boolean(option.required),
    positional: Boolean(option.positional),
    description: option.description || "",
  };
  if (option.enum) out.enum = option.enum;
  if (option.kind && option.kind !== "integer") out.format = option.kind;
  return out;
}

function describeCommand(name) {
  const command = COMMANDS[name];
  return {
    command: name,
    summary: command.summary,
    mutating: Boolean(command.mutating),
    passthrough: Boolean(command.passthrough),
    options: Object.entries(optionsFor(name)).map(([key, option]) =>
      describeOption(key, option),
    ),
  };
}

function runSchema(options) {
  if (options.command) {
    if (!COMMANDS[options.command]) {
      throw new CliError(
        "UNKNOWN_COMMAND",
        `Unknown command: ${options.command}`,
        {
          hint: "Run: zai-deploy schema",
        },
      );
    }
    return { success: true, data: describeCommand(options.command) };
  }
  return {
    success: true,
    data: {
      ...versionInfo(),
      commands: Object.keys(COMMANDS).map((name) => ({
        command: name,
        summary: COMMANDS[name].summary,
        mutating: Boolean(COMMANDS[name].mutating),
      })),
      envelope: {
        success: "boolean",
        cliVersion: "string",
        schemaVersion: "integer",
        command: "string",
        data: "object (command specific); deploy commands put their result fields at the top level",
        summary: "string, optional human-readable summary",
        warnings: "string[]",
        error: "null | { code, message, retryable, hint, details? }",
      },
      exitCodes: {
        0: "success (including needsUserInput results)",
        1: "command failed (business failure, DEPLOY_FAILED, INTERNAL_ERROR)",
        2: "usage error (INVALID_ARGUMENT, UNKNOWN_COMMAND, SKILL_NOT_FOUND)",
        3: "configuration error (AUTH_TOKEN_MISSING, BASE_URL_MISSING, UNSUPPORTED_BASE_URL)",
        4: "remote API error (API_ERROR)",
        5: "network error (NETWORK_ERROR, retryable)",
        6: "version mismatch (VERSION_MISMATCH, skill print --strict)",
      },
      errorCodes: ERROR_EXIT_CODES,
      environment: {
        ANTHROPIC_AUTH_TOKEN: "token for usage/feedback; deploy fallback token",
        ANTHROPIC_BASE_URL: "platform base URL (api.z.ai or open.bigmodel.cn)",
        ZAI_API_TOKEN: "deploy API token (preferred for deploy)",
        ZAI_API_BASE_URL: "deploy API base URL override",
        ZAI_PROJECT_SETTINGS_PATH:
          "deploy settings file (default .zai/deploy/tcb-settings.json)",
        ZAI_DEPLOY_LANG: "default guide language for skill print (en | zh-CN)",
      },
    },
  };
}

function runDoctor(_options, runtime = {}) {
  const env = runtime.env || process.env;
  const { runSkillList } = require("./commands/skill");
  const { resolveDeployContext } = require("../lib/common/auth");
  const major = Number(process.versions.node.split(".")[0]);
  const deploy = resolveDeployContext({ env });
  const guides = runSkillList().data.guides;
  const checks = [
    {
      name: "node",
      ok: major >= 18,
      detail: `Node.js ${process.version} (requires >= 18)`,
    },
    {
      name: "monitorToken",
      ok: Boolean(env.ANTHROPIC_AUTH_TOKEN),
      detail: "ANTHROPIC_AUTH_TOKEN is set",
    },
    {
      name: "platform",
      ok: Boolean(detectPlatform(env.ANTHROPIC_BASE_URL)),
      detail: `ANTHROPIC_BASE_URL platform: ${detectPlatform(env.ANTHROPIC_BASE_URL) || "unrecognized or unset"}`,
    },
    {
      name: "deployToken",
      ok: Boolean(deploy.token),
      detail: "ZAI_API_TOKEN or ANTHROPIC_AUTH_TOKEN is set",
    },
    {
      name: "guides",
      ok: guides.every((guide) => guide.langs.length === 2),
      detail: `${guides.length} guides bundled (en + zh-CN)`,
    },
  ];
  return {
    success: true,
    data: { ...versionInfo(), deployApiBase: deploy.baseUrl, checks },
    summary: checks
      .map(
        (check) =>
          `${check.ok ? "ok  " : "FAIL"} ${check.name}: ${check.detail}`,
      )
      .join("\n"),
  };
}

function pickFields(data, fields) {
  if (!fields || !data || typeof data !== "object") return data;
  const out = {};
  for (const field of fields) {
    const parts = field.split(".");
    let source = data;
    let target = out;
    for (let i = 0; i < parts.length; i += 1) {
      if (
        source === null ||
        typeof source !== "object" ||
        !(parts[i] in source)
      )
        break;
      if (i === parts.length - 1) {
        target[parts[i]] = source[parts[i]];
      } else {
        target[parts[i]] = target[parts[i]] || {};
        target = target[parts[i]];
        source = source[parts[i]];
      }
    }
  }
  return out;
}

async function dispatch(name, args, runtime) {
  if (COMMANDS[name].passthrough) {
    const { runDeployStatic } = require("./commands/deploy");
    return { options: { output: null }, result: await runDeployStatic(args) };
  }
  const spec = optionsFor(name);
  const parsed = parseArgv(args, spec, {
    commandName: name,
    positionals: COMMANDS[name].positionals || [],
  });
  if (parsed.help) {
    return {
      options: parsed,
      result: { success: true, data: describeCommand(name) },
    };
  }
  const options = validateOptions(mergePayload(parsed, spec, name), spec);

  let result;
  switch (name) {
    case "version":
      result = { success: true, data: versionInfo() };
      break;
    case "doctor":
      result = runDoctor(options, runtime);
      break;
    case "schema":
      result = runSchema(options);
      break;
    case "usage":
      result = await require("./commands/usage").runUsage(options, runtime);
      result.data = pickFields(result.data, options.fields);
      break;
    case "feedback submit":
      result = await require("./commands/feedback").runFeedbackSubmit(
        options,
        runtime,
      );
      break;
    case "skill list":
      result = require("./commands/skill").runSkillList();
      break;
    case "skill print":
      result = require("./commands/skill").runSkillPrint(options, runtime);
      break;
    default:
      result = await require("./commands/deploy").runDeployCommand(
        name,
        options,
        runtime,
      );
  }
  return { options, result };
}

function buildEnvelope(command, result) {
  const { rawOutput, ...rest } = result;
  return {
    success: rest.success !== false,
    cliVersion: CLI_VERSION,
    schemaVersion: SCHEMA_VERSION,
    command,
    ...rest,
    warnings: rest.warnings || [],
    error: rest.error || null,
  };
}

// Pre-scan argv for --output so even parse errors honour the format.
function requestedOutput(argv) {
  for (let i = 0; i < argv.length; i += 1) {
    if (
      argv[i] === "--output" &&
      (argv[i + 1] === "json" || argv[i + 1] === "text")
    )
      return argv[i + 1];
    if (argv[i] === "--output=json" || argv[i] === "--output=text")
      return argv[i].slice(9);
  }
  return null;
}

function writeResult({ envelope, output, rawOutput, stdout, stderr }) {
  for (const warning of envelope.warnings) {
    stderr.write(`${CLI_NAME}: warning: ${warning}\n`);
  }
  if (output === "text") {
    if (envelope.error) {
      stderr.write(
        `${CLI_NAME}: error [${envelope.error.code}]: ${envelope.error.message}\n`,
      );
      if (envelope.error.hint)
        stderr.write(`${CLI_NAME}: hint: ${envelope.error.hint}\n`);
    }
    const text =
      rawOutput ||
      envelope.finalReport ||
      envelope.summary ||
      envelope.message ||
      (envelope.data !== undefined
        ? JSON.stringify(envelope.data, null, 2)
        : "");
    if (text) stdout.write(`${text}\n`);
    return;
  }
  if (output === "markdown") {
    stdout.write(rawOutput.endsWith("\n") ? rawOutput : `${rawOutput}\n`);
    return;
  }
  stdout.write(`${JSON.stringify(envelope)}\n`);
}

async function main(argv = process.argv.slice(2), runtime = {}) {
  const stdout = runtime.stdout || process.stdout;
  const stderr = runtime.stderr || process.stderr;
  const env = runtime.env || process.env;
  const context = { ...runtime, env };

  if (argv.length === 1 && (argv[0] === "--version" || argv[0] === "-v")) {
    argv = ["version"];
  }
  if (
    argv.length === 0 ||
    (argv.length === 1 && (argv[0] === "--help" || argv[0] === "-h"))
  ) {
    argv = ["schema"];
  }

  let command = argv.slice(0, 2).join(" ");
  let output = requestedOutput(argv);
  let envelope;
  let rawOutput = null;
  try {
    const resolved = resolveCommand(argv);
    command = resolved.name;
    const { options, result } = await dispatch(
      resolved.name,
      resolved.args,
      context,
    );
    output = options.output || output;
    rawOutput = result.rawOutput || null;
    envelope = buildEnvelope(command, result);
    if (command === "skill print" && rawOutput && output !== "json") {
      output = output === "text" ? "text" : "markdown";
    }
  } catch (error) {
    envelope = buildEnvelope(command, {
      success: false,
      error: toErrorObject(error),
    });
  }

  writeResult({
    envelope,
    output: output || "json",
    rawOutput,
    stdout,
    stderr,
  });
  if (envelope.success) return EXIT_CODES.OK;
  return envelope.error
    ? exitCodeForError(envelope.error.code)
    : EXIT_CODES.FAILURE;
}

module.exports = {
  buildEnvelope,
  describeCommand,
  main,
  pickFields,
  resolveCommand,
  runSchema,
};
