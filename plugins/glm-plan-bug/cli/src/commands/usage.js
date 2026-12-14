"use strict";

const { CliError } = require("../core/errors");
const { resolveMonitorContext } = require("../core/platform");

const RESPONSE_PREVIEW_LIMIT = 2000;

function formatDateTime(date) {
  const pad = (n) => String(n).padStart(2, "0");
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ` +
    `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
  );
}

// From yesterday at the current hour (HH:00:00) to today at the end of the
// current hour (HH:59:59).
function usageWindow(now = new Date()) {
  const start = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - 1,
    now.getHours(),
    0,
    0,
    0,
  );
  const end = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    now.getHours(),
    59,
    59,
    999,
  );
  return { startTime: formatDateTime(start), endTime: formatDateTime(end) };
}

function processQuotaLimit(data) {
  if (!data || !Array.isArray(data.limits)) return data;
  return {
    ...data,
    limits: data.limits.map((item) => {
      if (item.type === "TOKENS_LIMIT") {
        return { type: "Token usage(5 Hour)", percentage: item.percentage };
      }
      if (item.type === "TIME_LIMIT") {
        return {
          type: "MCP usage(1 Month)",
          percentage: item.percentage,
          currentUsage: item.currentValue,
          total: item.usage,
          usageDetails: item.usageDetails,
        };
      }
      return item;
    }),
  };
}

// Shared monitor-API request helper. Authorization carries the raw token
// (no "Bearer" prefix), matching the monitor API contract.
async function monitorRequest({
  url,
  token,
  method = "GET",
  body,
  label,
  fetchImpl,
}) {
  const doFetch = fetchImpl || globalThis.fetch;
  let response;
  try {
    response = await doFetch(url, {
      method,
      headers: {
        Authorization: token,
        "Accept-Language": "en-US,en",
        "Content-Type": "application/json",
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (error) {
    throw new CliError(
      "NETWORK_ERROR",
      `[${label}] request failed: ${error.message}`,
      {
        retryable: true,
      },
    );
  }

  const text = await response.text();
  if (response.status !== 200) {
    throw new CliError("API_ERROR", `[${label}] HTTP ${response.status}`, {
      details: {
        httpStatus: response.status,
        body: text.slice(0, RESPONSE_PREVIEW_LIMIT),
      },
    });
  }
  try {
    return JSON.parse(text);
  } catch (_) {
    return { raw: text.slice(0, RESPONSE_PREVIEW_LIMIT) };
  }
}

async function runUsage(options, runtime = {}) {
  const context = resolveMonitorContext(runtime.env);
  const window = usageWindow(runtime.now);
  const query = `?startTime=${encodeURIComponent(window.startTime)}&endTime=${encodeURIComponent(window.endTime)}`;
  const base = `${context.origin}/api/monitor/usage`;
  const request = (path, label, withQuery) =>
    monitorRequest({
      url: `${base}/${path}${withQuery ? query : ""}`,
      token: context.token,
      label,
      fetchImpl: runtime.fetchImpl,
    });

  const modelUsage = await request("model-usage", "Model usage", true);
  const toolUsage = await request("tool-usage", "Tool usage", true);
  const quotaLimit = await request("quota/limit", "Quota limit", false);

  return {
    success: true,
    platform: context.platform,
    data: {
      window,
      modelUsage: modelUsage.data !== undefined ? modelUsage.data : modelUsage,
      toolUsage: toolUsage.data !== undefined ? toolUsage.data : toolUsage,
      quotaLimit:
        quotaLimit.data !== undefined
          ? processQuotaLimit(quotaLimit.data)
          : quotaLimit,
    },
  };
}

module.exports = {
  formatDateTime,
  monitorRequest,
  processQuotaLimit,
  runUsage,
  usageWindow,
};
