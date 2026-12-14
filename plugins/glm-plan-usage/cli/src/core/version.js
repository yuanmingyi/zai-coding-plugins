"use strict";

const path = require("path");

const pkg = require(path.join(__dirname, "..", "..", "package.json"));

const CLI_NAME = "zai-deploy";
const CLI_VERSION = pkg.version;
// Bump on breaking changes to the JSON envelope or exit-code contract.
const SCHEMA_VERSION = 1;

module.exports = { CLI_NAME, CLI_VERSION, SCHEMA_VERSION };
