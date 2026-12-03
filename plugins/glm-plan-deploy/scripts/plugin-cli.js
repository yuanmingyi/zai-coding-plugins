"use strict";

const {
  runArbitraryDatabaseStatus,
  runArbitraryDatabaseSync,
} = require("./arbitrary/databaseMigrations");
const { runArbitraryDeploy } = require("./arbitrary/deploy");
const {
  previewDeleteProject,
  runDeleteProject,
} = require("./lifecycle/deleteProject");
const { runStatusArbitrary } = require("./lifecycle/statusArbitrary");
const { runDeployStaticWebsiteCli } = require("./deploy-static-website");

async function main(argv = process.argv.slice(2)) {
  const args = [...argv];
  const jsonOutput = args.includes("--json");
  const command = args.shift();
  const filteredArgs = args.filter((item) => item !== "--json");

  let result;
  switch (command) {
    case "deploy-arbitrary":
      result = await runArbitraryDeploy(
        buildDeployArbitraryOptions(filteredArgs),
      );
      break;
    case "deploy-static-website":
      result = (await runDeployStaticWebsiteCli(filteredArgs)).result;
      break;
    case "db-status-arbitrary":
      result = await runArbitraryDatabaseStatus({
        cwd: readFlagValue(filteredArgs, "--cwd"),
        appName: readFlagValue(filteredArgs, "--appName"),
        projectId: readFlagValue(filteredArgs, "--projectId"),
        bindingId: readFlagValue(filteredArgs, "--bindingId"),
        framework: readFlagValue(filteredArgs, "--framework"),
        migrationCommand: readFlagValue(filteredArgs, "--migrationCommand"),
        agentWorkDir: readFlagValue(filteredArgs, "--agentWorkDir"),
      });
      break;
    case "db-sync-arbitrary":
      result = await runArbitraryDatabaseSync({
        cwd: readFlagValue(filteredArgs, "--cwd"),
        appName: readFlagValue(filteredArgs, "--appName"),
        projectId: readFlagValue(filteredArgs, "--projectId"),
        bindingId: readFlagValue(filteredArgs, "--bindingId"),
        framework: readFlagValue(filteredArgs, "--framework"),
        migrationCommand: readFlagValue(filteredArgs, "--migrationCommand"),
        agentWorkDir: readFlagValue(filteredArgs, "--agentWorkDir"),
        confirm: filteredArgs.includes("--confirm"),
      });
      break;
    case "delete-project":
      if (filteredArgs.includes("--preview")) {
        result = await previewDeleteProject({
          projectId: readFlagValue(filteredArgs, "--projectId"),
        });
      } else {
        result = await runDeleteProject({
          projectId: readFlagValue(filteredArgs, "--projectId"),
          projectName: readFlagValue(filteredArgs, "--projectName"),
        });
      }
      break;
    case "status-arbitrary":
      result = await runStatusArbitrary();
      break;
    default:
      result = {
        success: false,
        message:
          "Usage: node plugin-cli.js <deploy-arbitrary|deploy-static-website|db-status-arbitrary|db-sync-arbitrary|delete-project|status-arbitrary> [--json]",
        summary:
          "Usage: node plugin-cli.js <deploy-arbitrary|deploy-static-website|db-status-arbitrary|db-sync-arbitrary|delete-project|status-arbitrary> [--json]",
      };
      break;
  }

  if (jsonOutput) {
    process.stdout.write(`${JSON.stringify(result)}\n`);
  } else {
    process.stdout.write(`${result.summary || result.message}\n`);
  }

  if (!result.success) {
    process.exitCode = 1;
  }
}

function readFlagValue(args, flagName) {
  const index = args.indexOf(flagName);
  if (index === -1 || index === args.length - 1) {
    return null;
  }

  return args[index + 1];
}

const DEPLOY_ARBITRARY_VALUE_FLAGS = {
  "--cwd": "cwd",
  "--path": "path",
  "--language": "language",
  "--version": "version",
  "--serviceRoot": "serviceRoot",
  "--buildCommand": "buildCommand",
  "--output": "output",
  "--startCommand": "startCommand",
  "--runtimeKind": "runtimeKind",
  "--framework": "framework",
  "--staticIndexFile": "staticIndexFile",
  "--databaseMode": "databaseMode",
  "--databaseType": "databaseType",
  "--databaseSync": "databaseSync",
  "--databaseBindingId": "databaseBindingId",
  "--databaseFramework": "databaseFramework",
  "--databaseMigrationCommand": "databaseMigrationCommand",
  "--agentWorkDir": "agentWorkDir",
  "--appName": "appName",
  "--pollIntervalMs": "pollIntervalMs",
};

const DEPLOY_ARBITRARY_BOOLEAN_FLAGS = {
  "--databaseSyncConfirm": "databaseSyncConfirm",
  "--publicAccess": "publicAccess",
};

// Parse argv positionally in one pass: a value flag always consumes the next
// token (even one starting with "--"), and boolean flags only count in flag
// position, so an option value can never toggle e.g. --publicAccess.
function buildDeployArbitraryOptions(args) {
  const options = {};
  for (const key of Object.values(DEPLOY_ARBITRARY_VALUE_FLAGS)) {
    options[key] = null;
  }
  for (const key of Object.values(DEPLOY_ARBITRARY_BOOLEAN_FLAGS)) {
    options[key] = false;
  }

  const seen = new Set();
  for (let index = 0; index < args.length; index += 1) {
    const token = args[index];
    if (
      Object.prototype.hasOwnProperty.call(DEPLOY_ARBITRARY_VALUE_FLAGS, token)
    ) {
      if (index === args.length - 1) {
        break;
      }
      const key = DEPLOY_ARBITRARY_VALUE_FLAGS[token];
      // First occurrence wins, matching readFlagValue's indexOf semantics.
      if (!seen.has(key)) {
        options[key] = args[index + 1];
        seen.add(key);
      }
      index += 1;
    } else if (
      Object.prototype.hasOwnProperty.call(
        DEPLOY_ARBITRARY_BOOLEAN_FLAGS,
        token,
      )
    ) {
      options[DEPLOY_ARBITRARY_BOOLEAN_FLAGS[token]] = true;
    }
  }

  return {
    cwd: options.cwd,
    path: options.path,
    language: options.language,
    version: options.version,
    serviceRoot: options.serviceRoot,
    buildCommand: options.buildCommand,
    output: options.output,
    startCommand: options.startCommand,
    runtimeKind: options.runtimeKind,
    framework: options.framework,
    staticIndexFile: options.staticIndexFile,
    databaseMode: options.databaseMode,
    databaseType: options.databaseType,
    databaseSync: options.databaseSync,
    databaseSyncConfirm: options.databaseSyncConfirm,
    databaseBindingId: options.databaseBindingId,
    databaseFramework: options.databaseFramework,
    databaseMigrationCommand: options.databaseMigrationCommand,
    agentWorkDir: options.agentWorkDir,
    appName: options.appName,
    pollIntervalMs: options.pollIntervalMs,
    publicAccess: options.publicAccess,
  };
}

if (require.main === module) {
  main().catch((error) => {
    process.stderr.write(`${error.message}\n`);
    process.exit(1);
  });
}

module.exports = {
  buildDeployArbitraryOptions,
  main,
};
