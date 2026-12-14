"use strict";

// Single source of truth for commands, options and their JSON schema.
// `zai-deploy schema` and `--help` are generated from this registry.

const GLOBAL_OPTIONS = {
  output: {
    type: "string",
    enum: ["json", "text"],
    global: true,
    hint: "The deploy build output directory flag is --output-dir.",
    description:
      "Output format. Default json (one JSON object on stdout); skill print defaults to raw Markdown.",
  },
  payload: {
    type: "string",
    kind: "text",
    global: true,
    description:
      "All command options as one JSON object (camelCase keys); cannot repeat a flag also passed on the command line.",
  },
  help: {
    type: "boolean",
    global: true,
    description: "Print this command's schema.",
  },
};

const DRY_RUN = {
  type: "boolean",
  flag: "--dry-run",
  global: true,
  description:
    "Validate inputs locally and report what would happen; makes no network calls and no changes.",
};

const FIELDS = {
  type: "string",
  kind: "fields",
  global: true,
  description:
    "Comma-separated dotted paths to keep in `data`, e.g. quotaLimit.limits.",
};

const CWD = {
  type: "string",
  kind: "path",
  absolute: true,
  description:
    "Absolute path of the target project directory (default: current directory).",
};

const DB_OPTIONS = {
  cwd: CWD,
  appName: { type: "string", description: "Override the remote app name." },
  projectId: { type: "string", kind: "id", description: "Remote project ID." },
  bindingId: {
    type: "string",
    kind: "id",
    description: "Database binding ID.",
  },
  framework: { type: "string", description: "Migration framework override." },
  migrationCommand: {
    type: "string",
    description: "Migration command override.",
  },
  agentWorkDir: {
    type: "string",
    kind: "path",
    absolute: true,
    description: "Reuse a previous work directory.",
  },
};

const COMMANDS = {
  version: {
    summary: "Print CLI name, version and JSON schema version.",
    options: {},
  },
  doctor: {
    summary:
      "Check Node.js, credentials (presence only), platform detection and bundled guides.",
    options: {},
  },
  schema: {
    summary: "Describe commands, options, exit codes and the JSON envelope.",
    positionals: ["command"],
    options: {
      command: {
        type: "string",
        positional: true,
        description: 'Command to describe, e.g. "deploy run".',
      },
    },
  },
  usage: {
    summary:
      "Query GLM Coding Plan model usage, tool usage and quota limits for the last 24 hours.",
    options: { fields: FIELDS },
  },
  "feedback submit": {
    summary: "Submit case feedback for the current conversation.",
    mutating: true,
    options: {
      feedback: {
        type: "string",
        kind: "text",
        required: true,
        description: "Feedback text.",
      },
      context: {
        type: "string",
        kind: "text",
        required: true,
        description: "Conversation summary plus the full conversation history.",
      },
      codeType: {
        type: "string",
        flag: "--code-type",
        aliases: ["--code_type"],
        description: "Programming language, e.g. javascript.",
      },
      happenedTime: {
        type: "string",
        flag: "--happened-time",
        aliases: ["--happened_time"],
        description: "When the issue happened, e.g. 2025-12-10 11:15:00.",
      },
      requestId: {
        type: "string",
        kind: "id",
        flag: "--request-id",
        aliases: ["--request_id"],
        description: "Request or session ID.",
      },
      dryRun: DRY_RUN,
    },
  },
  "deploy run": {
    summary:
      "Analyse, build, upload and deploy the project (any language) and return the final report.",
    mutating: true,
    options: {
      cwd: CWD,
      path: {
        type: "string",
        kind: "path",
        description:
          "Deploy entry path inside the project (directory or HTML file).",
      },
      language: { type: "string", description: "Runtime language override." },
      version: { type: "string", description: "Runtime version override." },
      serviceRoot: {
        type: "string",
        kind: "path",
        description: "Service root override.",
      },
      buildCommand: { type: "string", description: "Build command override." },
      outputDir: {
        type: "string",
        kind: "path",
        flag: "--output-dir",
        description: "Build output directory override.",
      },
      startCommand: { type: "string", description: "Start command override." },
      runtimeKind: {
        type: "string",
        enum: ["static", "process"],
        description: "Runtime kind override.",
      },
      framework: { type: "string", description: "Framework override." },
      staticIndexFile: {
        type: "string",
        kind: "path",
        description: "Static index file override.",
      },
      databaseMode: {
        type: "string",
        enum: ["managed", "external", "skip"],
        description: "Database handling.",
      },
      databaseType: {
        type: "string",
        enum: ["mysql", "postgresql"],
        description: "Managed database type.",
      },
      databaseSync: {
        type: "string",
        enum: ["auto", "check", "apply", "skip"],
        description: "Deploy-time migration gate (default auto).",
      },
      databaseSyncConfirm: {
        type: "boolean",
        description: "Confirm applying migrations with --databaseSync apply.",
      },
      databaseBindingId: {
        type: "string",
        kind: "id",
        description: "External database binding ID.",
      },
      databaseFramework: {
        type: "string",
        description: "Migration framework override.",
      },
      databaseMigrationCommand: {
        type: "string",
        description: "Migration command override.",
      },
      agentWorkDir: {
        type: "string",
        kind: "path",
        absolute: true,
        description: "Reuse the work directory from a previous result.",
      },
      appName: { type: "string", description: "Override the remote app name." },
      pollIntervalMs: {
        type: "string",
        kind: "integer",
        description: "Task polling interval in milliseconds.",
      },
      publicAccess: {
        type: "boolean",
        description:
          "Opt out of the server-restricted default access (sends publicAccess: true).",
      },
      dryRun: DRY_RUN,
    },
  },
  "deploy static": {
    summary:
      "Deploy a static website (arguments are passed through to the static deploy helper).",
    mutating: true,
    passthrough: true,
    options: {},
  },
  "deploy status": {
    summary: "Get the status of the last deployment of the project.",
    options: { cwd: CWD },
  },
  "deploy delete": {
    summary:
      "Delete a project with all its deployments. Use --preview first; it returns the confirmation prompt.",
    mutating: true,
    options: {
      cwd: CWD,
      preview: {
        type: "boolean",
        description:
          "Read-only: resolve the project and return the confirmation prompt (or the remote project list).",
      },
      projectId: {
        type: "string",
        kind: "id",
        description: "Remote project ID (from the preview project list).",
      },
      projectName: {
        type: "string",
        description: "Remote project name (from the preview project list).",
      },
      dryRun: DRY_RUN,
    },
  },
  "deploy db-status": {
    summary:
      "Check remote database migration status through the deploy API server.",
    options: DB_OPTIONS,
  },
  "deploy db-sync": {
    summary:
      "Apply checked-in migrations to the remote database; requires --confirm after reviewing the first result.",
    mutating: true,
    options: {
      ...DB_OPTIONS,
      confirm: {
        type: "boolean",
        description: "Apply the migrations (only after the user confirmed).",
      },
      dryRun: DRY_RUN,
    },
  },
  "skill list": {
    summary: "List the skill and agent guides bundled with this CLI version.",
    options: {},
  },
  "skill print": {
    summary:
      "Print a bundled skill/agent guide as Markdown for this exact CLI version.",
    positionals: ["name"],
    options: {
      name: {
        type: "string",
        kind: "id",
        positional: true,
        required: true,
        description: "Guide name (see skill list).",
      },
      lang: {
        type: "string",
        enum: ["en", "zh-CN"],
        description:
          "Guide language (default: zh-CN on ZHIPU, otherwise en; ZAI_DEPLOY_LANG overrides).",
      },
      expectVersion: {
        type: "string",
        kind: "semver",
        flag: "--expect-version",
        description:
          "CLI version the calling stub was built for; a mismatch adds a warning banner.",
      },
      strict: {
        type: "boolean",
        description:
          "With --expect-version, fail with VERSION_MISMATCH (exit 6) instead of warning.",
      },
    },
  },
};

const COMMAND_GROUPS = {
  feedback: ["submit"],
  deploy: ["run", "static", "status", "delete", "db-status", "db-sync"],
  skill: ["list", "print"],
};

function optionsFor(commandName) {
  return { ...COMMANDS[commandName].options, ...GLOBAL_OPTIONS };
}

module.exports = { COMMANDS, COMMAND_GROUPS, GLOBAL_OPTIONS, optionsFor };
