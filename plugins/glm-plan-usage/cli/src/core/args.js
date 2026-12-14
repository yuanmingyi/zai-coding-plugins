"use strict";

const path = require("path");

const { CliError } = require("./errors");

// Any C0 control character or DEL. Agents can emit invisible characters.
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;
// Long free-text fields may keep tab / newline / carriage return.
const TEXT_CONTROL_CHARS = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;
// Resource IDs must not smuggle query strings, fragments, encodings or paths.
const ID_FORBIDDEN = /[?#%/\\\s]/;
// Pre-encoded traversal / separators (agents double-encode paths).
const ENCODED_PATH = /%(?:2e|2f|5c)/i;
const SEMVER = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const FIELDS = /^[A-Za-z0-9_.]+(?:,[A-Za-z0-9_.]+)*$/;

function kebab(name) {
  return name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
}

function camel(name) {
  return name.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
}

function flagNamesFor(key, option) {
  const primary = option.flag || `--${key}`;
  const names = new Set([primary, `--${key}`, `--${kebab(key)}`]);
  for (const alias of option.aliases || []) names.add(alias);
  return { primary, names: [...names] };
}

function buildFlagIndex(options) {
  const index = new Map();
  for (const [key, option] of Object.entries(options)) {
    if (option.positional) continue;
    for (const name of flagNamesFor(key, option).names) {
      index.set(name, key);
    }
  }
  return index;
}

function invalid(message, hint) {
  return new CliError("INVALID_ARGUMENT", message, { hint });
}

function primaryFlag(key, option) {
  return flagNamesFor(key, option).primary;
}

// Parse argv against an option spec. Value flags always consume the next
// token (even one that starts with "--"), so an option value can never toggle
// a boolean flag. Unknown flags, missing values and duplicates are errors.
function parseArgv(argv, options, { commandName, positionals = [] } = {}) {
  const index = buildFlagIndex(options);
  const values = {};
  const rest = [];
  const hint = `Run: zai-deploy schema ${commandName || ""}`.trim();

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === "--") {
      rest.push(...argv.slice(i + 1));
      break;
    }
    if (token.startsWith("-") && token !== "-") {
      let name = token;
      let inline = null;
      const eq = token.indexOf("=");
      if (token.startsWith("--") && eq !== -1) {
        name = token.slice(0, eq);
        inline = token.slice(eq + 1);
      }
      if (name === "-h") name = "--help";
      const key = index.get(name);
      if (!key) {
        throw invalid(`Unknown option: ${name}`, hint);
      }
      const option = options[key];
      if (Object.prototype.hasOwnProperty.call(values, key)) {
        throw invalid(`Duplicate option: ${primaryFlag(key, option)}`, hint);
      }
      if (option.type === "boolean") {
        if (inline === null) {
          values[key] = true;
        } else if (inline === "true" || inline === "false") {
          values[key] = inline === "true";
        } else {
          throw invalid(
            `${primaryFlag(key, option)} is a boolean flag; use it without a value`,
            hint,
          );
        }
        continue;
      }
      let value = inline;
      if (value === null) {
        if (i + 1 >= argv.length) {
          throw invalid(`Missing value for ${primaryFlag(key, option)}`, hint);
        }
        value = argv[i + 1];
        i += 1;
      }
      values[key] = value;
      continue;
    }
    rest.push(token);
  }

  if (rest.length > positionals.length) {
    throw invalid(`Unexpected argument: ${rest[positionals.length]}`, hint);
  }
  positionals.forEach((name, i) => {
    if (rest[i] !== undefined) values[name] = rest[i];
  });
  return values;
}

// --payload '<json>' supplies the same options as one JSON object.
function mergePayload(values, options, commandName) {
  if (values.payload === undefined) return values;
  let payload;
  try {
    payload = JSON.parse(values.payload);
  } catch (error) {
    throw invalid(`--payload is not valid JSON: ${error.message}`);
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw invalid("--payload must be a JSON object");
  }
  const merged = { ...values };
  delete merged.payload;
  for (const [rawKey, value] of Object.entries(payload)) {
    const key = camel(rawKey);
    const option = options[key];
    if (!option || option.global) {
      throw invalid(
        `Unknown payload field: ${rawKey}`,
        `Run: zai-deploy schema ${commandName}`,
      );
    }
    if (Object.prototype.hasOwnProperty.call(merged, key)) {
      throw invalid(
        `Payload field ${rawKey} conflicts with ${primaryFlag(key, option)}`,
      );
    }
    if (option.type === "boolean") {
      if (typeof value !== "boolean") {
        throw invalid(`Payload field ${rawKey} must be a boolean`);
      }
    } else if (typeof value === "number" && option.kind === "integer") {
      merged[key] = String(value);
      continue;
    } else if (typeof value !== "string") {
      throw invalid(`Payload field ${rawKey} must be a string`);
    }
    merged[key] = value;
  }
  return merged;
}

function validateValue(key, option, value) {
  const flag = primaryFlag(key, option);
  if (option.type === "boolean") return value;

  const kind = option.kind || "string";
  const control = kind === "text" ? TEXT_CONTROL_CHARS : CONTROL_CHARS;
  if (control.test(value)) {
    throw invalid(`${flag} contains control characters`);
  }
  if (kind !== "text" && value.trim() === "") {
    throw invalid(`${flag} must not be empty`);
  }

  switch (kind) {
    case "id":
      if (ID_FORBIDDEN.test(value)) {
        throw invalid(
          `${flag} must be a plain identifier (no ?, #, %, /, \\ or whitespace)`,
        );
      }
      return value;
    case "path":
      if (ENCODED_PATH.test(value)) {
        throw invalid(
          `${flag} must not contain percent-encoded path characters`,
        );
      }
      return option.absolute ? path.resolve(value) : value;
    case "integer":
      if (!/^\d+$/.test(value))
        throw invalid(`${flag} must be a non-negative integer`);
      return Number(value);
    case "semver":
      if (!SEMVER.test(value))
        throw invalid(`${flag} must be a version like 1.2.3`);
      return value;
    case "fields":
      if (!FIELDS.test(value)) {
        throw invalid(`${flag} must be a comma-separated list of field paths`);
      }
      return value.split(",");
    default:
      if (option.enum && !option.enum.includes(value)) {
        throw invalid(
          `${flag} must be one of: ${option.enum.join(", ")}`,
          option.hint,
        );
      }
      return value;
  }
}

function validateOptions(values, options) {
  const out = {};
  for (const [key, option] of Object.entries(options)) {
    if (values[key] === undefined) {
      if (option.required) {
        throw invalid(`Missing required option ${primaryFlag(key, option)}`);
      }
      out[key] = option.type === "boolean" ? false : null;
      continue;
    }
    out[key] = validateValue(key, option, values[key]);
  }
  return out;
}

module.exports = {
  CONTROL_CHARS,
  camel,
  flagNamesFor,
  kebab,
  mergePayload,
  parseArgv,
  primaryFlag,
  validateOptions,
  validateValue,
};
