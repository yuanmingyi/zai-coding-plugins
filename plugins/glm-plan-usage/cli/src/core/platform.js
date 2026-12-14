"use strict";

const { CliError } = require("./errors");

const SUPPORTED_BASE_URLS = [
  "https://api.z.ai/api/anthropic",
  "https://open.bigmodel.cn/api/anthropic",
];

// Platform detection for the monitor APIs (usage + feedback). Mirrors the
// rules of the original query-usage.mjs / submit-feedback.mjs scripts.
function detectPlatform(baseUrl) {
  const value = String(baseUrl || "");
  if (value.includes("api.z.ai")) return "ZAI";
  if (value.includes("open.bigmodel.cn") || value.includes("dev.bigmodel.cn")) {
    return "ZHIPU";
  }
  return null;
}

function resolveMonitorContext(env = process.env) {
  const baseUrl = env.ANTHROPIC_BASE_URL || "";
  const token = env.ANTHROPIC_AUTH_TOKEN || "";

  if (!token) {
    throw new CliError(
      "AUTH_TOKEN_MISSING",
      "ANTHROPIC_AUTH_TOKEN is not set",
      {
        hint: 'Set it and retry: export ANTHROPIC_AUTH_TOKEN="your-token-here"',
      },
    );
  }
  if (!baseUrl) {
    throw new CliError("BASE_URL_MISSING", "ANTHROPIC_BASE_URL is not set", {
      hint: `Set it to one of: ${SUPPORTED_BASE_URLS.join(", ")}`,
    });
  }

  let parsed;
  try {
    parsed = new URL(baseUrl);
  } catch (_) {
    parsed = null;
  }
  const platform = parsed ? detectPlatform(baseUrl) : null;
  if (!platform) {
    throw new CliError(
      "UNSUPPORTED_BASE_URL",
      `Unrecognized ANTHROPIC_BASE_URL: ${baseUrl}`,
      { hint: `Supported values: ${SUPPORTED_BASE_URLS.join(", ")}` },
    );
  }

  return {
    platform,
    origin: `${parsed.protocol}//${parsed.host}`,
    token,
  };
}

// Default guide language: explicit env override, then platform (ZHIPU users
// get Chinese, everyone else English).
function resolveDefaultLang(env = process.env) {
  if (env.ZAI_DEPLOY_LANG === "zh-CN" || env.ZAI_DEPLOY_LANG === "en") {
    return env.ZAI_DEPLOY_LANG;
  }
  const platform = detectPlatform(
    env.ANTHROPIC_BASE_URL || env.ZAI_API_BASE_URL,
  );
  return platform === "ZHIPU" ? "zh-CN" : "en";
}

module.exports = {
  SUPPORTED_BASE_URLS,
  detectPlatform,
  resolveDefaultLang,
  resolveMonitorContext,
};
