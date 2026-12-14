"use strict";

const {
  AUTH_TOKEN_MESSAGE,
  resolveDeployContext,
} = require("../../lib/common/auth");

// Deploy commands wrap the existing deploy library unchanged. Its result
// objects (success, message, summary, needsUserInput, finalReport,
// classification, ...) are passed through as the top-level JSON envelope.
const HANDLERS = {
  "deploy run": async ({ outputDir, ...options }) =>
    require("../../lib/arbitrary/deploy").runArbitraryDeploy({
      ...options,
      output: outputDir,
    }),
  "deploy status": async (options) =>
    require("../../lib/lifecycle/statusArbitrary").runStatusArbitrary(
      withCwd(options),
    ),
  "deploy delete": async (options) => {
    const lifecycle = require("../../lib/lifecycle/deleteProject");
    const opts = withCwd({ projectId: options.projectId, cwd: options.cwd });
    if (options.preview) return lifecycle.previewDeleteProject(opts);
    return lifecycle.runDeleteProject({
      ...opts,
      projectName: options.projectName,
    });
  },
  "deploy db-status": async (options) =>
    require("../../lib/arbitrary/databaseMigrations").runArbitraryDatabaseStatus(
      options,
    ),
  "deploy db-sync": async (options) =>
    require("../../lib/arbitrary/databaseMigrations").runArbitraryDatabaseSync(
      options,
    ),
};

function withCwd(options) {
  const out = { ...options };
  if (!out.cwd) delete out.cwd;
  return out;
}

function stripGlobals(options) {
  const out = { ...options };
  delete out.output;
  delete out.dryRun;
  delete out.help;
  delete out.payload;
  return out;
}

async function runDeployCommand(commandName, options, runtime = {}) {
  const deployOptions = stripGlobals(options);
  if (options.dryRun) {
    const context = resolveDeployContext({
      cwd: options.cwd || undefined,
      env: runtime.env,
    });
    return {
      success: true,
      dryRun: true,
      data: {
        command: commandName,
        options: deployOptions,
        apiBase: context.baseUrl,
        tokenConfigured: Boolean(context.token),
        projectSettingsPath: context.projectSettingsPath,
      },
      summary: `Dry run: ${commandName} arguments are valid; nothing was built, uploaded or changed.`,
    };
  }
  const result = await HANDLERS[commandName](deployOptions);
  return normalizeDeployResult(result);
}

async function runDeployStatic(argv) {
  const {
    runDeployStaticWebsiteCli,
  } = require("../../lib/deploy-static-website");
  const { result } = await runDeployStaticWebsiteCli(
    argv.filter((item) => item !== "--json"),
  );
  return normalizeDeployResult(result);
}

function normalizeDeployResult(result) {
  if (!result || result.success !== false) return result;
  const code =
    result.message === AUTH_TOKEN_MESSAGE
      ? "AUTH_TOKEN_MISSING"
      : "DEPLOY_FAILED";
  return {
    ...result,
    error: {
      code,
      message: result.message || result.summary || "Deploy command failed",
      retryable: Boolean(
        result.classification && result.classification.retryable,
      ),
      hint: null,
    },
  };
}

module.exports = {
  HANDLERS,
  normalizeDeployResult,
  runDeployCommand,
  runDeployStatic,
};
