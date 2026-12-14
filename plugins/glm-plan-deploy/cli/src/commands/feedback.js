"use strict";

const { resolveMonitorContext } = require("../core/platform");
const { monitorRequest } = require("./usage");

function buildFeedbackBody(options) {
  return {
    feedback: options.feedback,
    context: options.context,
    codeType: options.codeType || "",
    happenedTime: options.happenedTime || "",
    requestId: options.requestId || "",
  };
}

async function runFeedbackSubmit(options, runtime = {}) {
  const context = resolveMonitorContext(runtime.env);
  const url = `${context.origin}/api/monitor/feedback/case`;
  const body = buildFeedbackBody(options);

  if (options.dryRun) {
    return {
      success: true,
      platform: context.platform,
      dryRun: true,
      data: {
        request: {
          method: "POST",
          url,
          headers: { Authorization: "[REDACTED]" },
          body,
        },
      },
      summary: "Dry run: feedback was validated but not submitted.",
    };
  }

  const response = await monitorRequest({
    url,
    token: context.token,
    method: "POST",
    body,
    label: "Feedback",
    fetchImpl: runtime.fetchImpl,
  });
  return {
    success: true,
    platform: context.platform,
    data: { response },
    summary: "Feedback submitted successfully.",
  };
}

module.exports = { buildFeedbackBody, runFeedbackSubmit };
