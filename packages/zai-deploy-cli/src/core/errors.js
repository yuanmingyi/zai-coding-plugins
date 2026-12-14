"use strict";

// Exit codes are a documented contract for agents and automation.
const EXIT_CODES = Object.freeze({
  OK: 0,
  FAILURE: 1,
  USAGE: 2,
  CONFIG: 3,
  API: 4,
  NETWORK: 5,
  VERSION_MISMATCH: 6,
});

const ERROR_EXIT_CODES = Object.freeze({
  INVALID_ARGUMENT: EXIT_CODES.USAGE,
  UNKNOWN_COMMAND: EXIT_CODES.USAGE,
  SKILL_NOT_FOUND: EXIT_CODES.USAGE,
  AUTH_TOKEN_MISSING: EXIT_CODES.CONFIG,
  BASE_URL_MISSING: EXIT_CODES.CONFIG,
  UNSUPPORTED_BASE_URL: EXIT_CODES.CONFIG,
  API_ERROR: EXIT_CODES.API,
  NETWORK_ERROR: EXIT_CODES.NETWORK,
  VERSION_MISMATCH: EXIT_CODES.VERSION_MISMATCH,
  DEPLOY_FAILED: EXIT_CODES.FAILURE,
  INTERNAL_ERROR: EXIT_CODES.FAILURE,
});

class CliError extends Error {
  constructor(code, message, options = {}) {
    super(message);
    this.name = "CliError";
    this.code = code;
    this.hint = options.hint || null;
    this.retryable = options.retryable === true;
    this.details = options.details || null;
  }
}

function exitCodeForError(code) {
  return Object.prototype.hasOwnProperty.call(ERROR_EXIT_CODES, code)
    ? ERROR_EXIT_CODES[code]
    : EXIT_CODES.FAILURE;
}

function toErrorObject(error) {
  if (error instanceof CliError) {
    const out = {
      code: error.code,
      message: error.message,
      retryable: error.retryable,
      hint: error.hint,
    };
    if (error.details) out.details = error.details;
    return out;
  }
  return {
    code: "INTERNAL_ERROR",
    message: error && error.message ? error.message : String(error),
    retryable: false,
    hint: null,
  };
}

module.exports = {
  CliError,
  ERROR_EXIT_CODES,
  EXIT_CODES,
  exitCodeForError,
  toErrorObject,
};
