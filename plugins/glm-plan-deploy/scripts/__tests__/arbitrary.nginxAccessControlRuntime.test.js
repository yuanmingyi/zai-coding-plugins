import { execFileSync } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";
import { fileURLToPath } from "url";

import { afterEach, describe, expect, it } from "vitest";

const TEST_DIR = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT_PATH = path.resolve(
  TEST_DIR,
  "..",
  "..",
  "resource",
  "contextPath",
  "nginx-access-control.sh",
);
const ENTRYPOINT_PATH = path.resolve(
  TEST_DIR,
  "..",
  "..",
  "resource",
  "contextPath",
  "entrypoint.sh",
);

function makeTempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "glm-plan-nginx-acl-"));
}

function encode(value) {
  return Buffer.from(value, "utf8").toString("base64");
}

function runScript(env) {
  return execFileSync("sh", [SCRIPT_PATH], {
    env: {
      PATH: process.env.PATH,
      ...env,
    },
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
}

describe("nginx access-control runtime script", () => {
  const tempDirs = [];

  afterEach(() => {
    while (tempDirs.length) {
      fs.rmSync(tempDirs.pop(), { recursive: true, force: true });
    }
  });

  it("decodes server-provided base64 nginx directives", () => {
    const tempDir = makeTempDir();
    tempDirs.push(tempDir);
    const realIpDirectives = [
      "set_real_ip_from 127.0.0.1;",
      "real_ip_header X-Envoy-External-Address;",
      "",
    ].join("\n");
    const accessDirectives = ["allow 211.102.241.96/29;", "deny all;", ""].join(
      "\n",
    );

    runScript({
      ZAI_ACCESS_CONTROL_ENABLED: "true",
      ZAI_ACCESS_CONTROL_ENFORCEMENT:
        "runtime-nginx-x-envoy-external-address-v1",
      ZAI_NGINX_ACCESS_CONTROL_DIR: tempDir,
      ZAI_NGINX_REAL_IP_DIRECTIVES_B64: encode(realIpDirectives),
      ZAI_NGINX_ACCESS_DIRECTIVES_B64: encode(accessDirectives),
    });

    expect(
      fs.readFileSync(path.join(tempDir, "nginx-real-ip.conf"), "utf8"),
    ).toBe(realIpDirectives);
    expect(
      fs.readFileSync(path.join(tempDir, "nginx-access-control.conf"), "utf8"),
    ).toBe(accessDirectives);
    expect(fs.readFileSync(path.join(tempDir, "nginx-http.conf"), "utf8")).toBe(
      "",
    );
  });

  it("decodes v2 http-level map/geo directives", () => {
    const tempDir = makeTempDir();
    tempDirs.push(tempDir);
    const realIpDirectives = "real_ip_header X-Envoy-External-Address;\n";
    const accessDirectives = "if ($zai_allowed = 0) {\n    return 403;\n}\n";
    const httpDirectives = [
      "geo $http_x_envoy_external_address $zai_edge_is_waf {",
      "    default 0;",
      "    47.110.0.0/16 1;",
      "}",
      "",
    ].join("\n");

    runScript({
      ZAI_ACCESS_CONTROL_ENABLED: "true",
      ZAI_ACCESS_CONTROL_ENFORCEMENT: "runtime-nginx-http-map-geo-v2",
      ZAI_NGINX_ACCESS_CONTROL_DIR: tempDir,
      ZAI_NGINX_REAL_IP_DIRECTIVES_B64: encode(realIpDirectives),
      ZAI_NGINX_ACCESS_DIRECTIVES_B64: encode(accessDirectives),
      ZAI_NGINX_HTTP_DIRECTIVES_B64: encode(httpDirectives),
    });

    expect(
      fs.readFileSync(path.join(tempDir, "nginx-real-ip.conf"), "utf8"),
    ).toBe(realIpDirectives);
    expect(
      fs.readFileSync(path.join(tempDir, "nginx-access-control.conf"), "utf8"),
    ).toBe(accessDirectives);
    expect(fs.readFileSync(path.join(tempDir, "nginx-http.conf"), "utf8")).toBe(
      httpDirectives,
    );
  });

  it("fails closed when v2 enforcement is missing http directives", () => {
    const tempDir = makeTempDir();
    tempDirs.push(tempDir);

    let error;
    try {
      runScript({
        ZAI_ACCESS_CONTROL_ENABLED: "true",
        ZAI_ACCESS_CONTROL_ENFORCEMENT: "runtime-nginx-http-map-geo-v2",
        ZAI_NGINX_ACCESS_CONTROL_DIR: tempDir,
        ZAI_NGINX_REAL_IP_DIRECTIVES_B64: encode(
          "real_ip_header X-Envoy-External-Address;\n",
        ),
        ZAI_NGINX_ACCESS_DIRECTIVES_B64: encode(
          "if ($zai_allowed = 0) {\n    return 403;\n}\n",
        ),
      });
    } catch (caught) {
      error = caught;
    }

    expect(error).toBeDefined();
    expect(String(error.stderr)).toContain(
      "ZAI_NGINX_HTTP_DIRECTIVES_B64 is required",
    );
  });

  it("creates empty include files when access control is disabled", () => {
    const tempDir = makeTempDir();
    tempDirs.push(tempDir);

    runScript({
      ZAI_NGINX_ACCESS_CONTROL_DIR: tempDir,
    });

    expect(
      fs.readFileSync(path.join(tempDir, "nginx-real-ip.conf"), "utf8"),
    ).toBe("");
    expect(
      fs.readFileSync(path.join(tempDir, "nginx-access-control.conf"), "utf8"),
    ).toBe("");
    expect(fs.readFileSync(path.join(tempDir, "nginx-http.conf"), "utf8")).toBe(
      "",
    );
  });

  it("fails closed when enabled but required directive env is missing", () => {
    const tempDir = makeTempDir();
    tempDirs.push(tempDir);

    let error;
    try {
      runScript({
        ZAI_ACCESS_CONTROL_ENABLED: "true",
        ZAI_NGINX_ACCESS_CONTROL_DIR: tempDir,
        ZAI_NGINX_REAL_IP_DIRECTIVES_B64: encode(
          "real_ip_header X-Envoy-External-Address;\n",
        ),
      });
    } catch (caught) {
      error = caught;
    }

    expect(error).toBeDefined();
    expect(String(error.stderr)).toContain(
      "ZAI_NGINX_ACCESS_DIRECTIVES_B64 is required",
    );
  });
});

describe("entrypoint diagnostic mode access control", () => {
  const tempDirs = [];

  afterEach(() => {
    while (tempDirs.length) {
      fs.rmSync(tempDirs.pop(), { recursive: true, force: true });
    }
  });

  // Run only the diagnostic helpers from entrypoint.sh with a stub nginx so
  // the rendered diagnostic config can be inspected without a real runtime.
  function runDiagnosticMode({ dumpPath }) {
    const tempDir = makeTempDir();
    tempDirs.push(tempDir);
    const binDir = path.join(tempDir, "bin");
    fs.mkdirSync(binDir);
    fs.writeFileSync(path.join(binDir, "nginx"), "#!/bin/sh\nexit 0\n", {
      mode: 0o755,
    });
    const source = fs.readFileSync(ENTRYPOINT_PATH, "utf8");
    const start = source.indexOf("write_diagnostic_dump() {");
    const end = source.indexOf("normalize_context_path() {");
    expect(start).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(start);
    const renderedPath = path.join(tempDir, "default.conf");
    const script = [
      "set -eu",
      source.slice(start, end),
      'enter_diagnostic_mode "test failure"',
      "",
    ].join("\n");
    execFileSync("sh", ["-c", script], {
      env: {
        PATH: `${binDir}:${process.env.PATH}`,
        PORT: "9000",
        APP_PORT: "9100",
        CONTEXT_PATH: "",
        USER_START_COMMAND: "node server.js",
        APP_STDERR_LOG: path.join(tempDir, "app-stderr.log"),
        APP_STDOUT_LOG: path.join(tempDir, "app-stdout.log"),
        DIAGNOSTIC_DUMP_PATH: dumpPath(tempDir),
        NGINX_RENDERED_PATH: renderedPath,
        ZAI_DEPLOY_DIAG_LINGER_SECONDS: "0",
      },
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    return fs.readFileSync(renderedPath, "utf8");
  }

  function expectAccessControlIncludes(rendered) {
    const lines = rendered.split("\n").map((line) => line.trim());
    expect(lines[0]).toBe("include /tmp/cc-deploy/nginx-http.conf;");
    expect(lines[1]).toBe("server {");
    const locationIndex = lines.indexOf("location / {");
    const realIpIndex = lines.indexOf(
      "include /tmp/cc-deploy/nginx-real-ip.conf;",
    );
    const accessIndex = lines.indexOf(
      "include /tmp/cc-deploy/nginx-access-control.conf;",
    );
    expect(realIpIndex).toBeGreaterThan(1);
    expect(accessIndex).toBeGreaterThan(realIpIndex);
    expect(locationIndex).toBeGreaterThan(accessIndex);
  }

  it("applies the access-control includes to the diagnostic dump server", () => {
    const rendered = runDiagnosticMode({
      dumpPath: (dir) => path.join(dir, "deploy-diagnostic.txt"),
    });

    expectAccessControlIncludes(rendered);
    expect(rendered).toContain("listen 9000;");
    expect(rendered).toContain("rewrite ^.*$ /deploy-diagnostic.txt break;");
  });

  it("applies the access-control includes to the inline fallback server", () => {
    const rendered = runDiagnosticMode({
      dumpPath: (dir) => path.join(dir, "missing-dir", "deploy-diagnostic.txt"),
    });

    expectAccessControlIncludes(rendered);
    expect(rendered).toContain("diagnostic dump unavailable");
    // The fixed response must sit behind try_files so v1 allow/deny (access
    // phase) run before it; a bare `return` in `location /` would bypass them.
    expect(rendered).toContain("try_files /__cc_deploy_no_such_file @diag;");
    const lines = rendered.split("\n").map((line) => line.trim());
    const returnIndex = lines.findIndex((line) =>
      line.startsWith("return 200"),
    );
    expect(lines.indexOf("location @diag {")).toBeGreaterThan(-1);
    expect(returnIndex).toBeGreaterThan(lines.indexOf("location @diag {"));
  });
});
