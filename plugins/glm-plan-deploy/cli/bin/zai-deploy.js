#!/usr/bin/env node
"use strict";

const { main } = require("../src/cli");

main().then(
  (code) => {
    process.exitCode = code;
  },
  (error) => {
    process.stderr.write(
      `zai-deploy: fatal: ${error && error.stack ? error.stack : error}\n`,
    );
    process.exitCode = 1;
  },
);
