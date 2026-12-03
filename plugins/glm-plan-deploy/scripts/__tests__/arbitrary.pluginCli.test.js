import { describe, expect, it } from "vitest";

import { buildDeployArbitraryOptions } from "../plugin-cli.js";

describe("plugin-cli", () => {
  it("parses deploy-arbitrary public access as an explicit boolean flag", () => {
    expect(
      buildDeployArbitraryOptions([
        "--cwd",
        "/tmp/demo",
        "--appName",
        "demo-app",
      ]),
    ).toMatchObject({
      cwd: "/tmp/demo",
      appName: "demo-app",
      publicAccess: false,
    });

    expect(
      buildDeployArbitraryOptions(["--cwd", "/tmp/demo", "--publicAccess"]),
    ).toMatchObject({
      cwd: "/tmp/demo",
      publicAccess: true,
    });
  });

  it("does not treat a value-flag argument as a boolean flag", () => {
    expect(
      buildDeployArbitraryOptions(["--appName", "--publicAccess"]),
    ).toMatchObject({ appName: "--publicAccess", publicAccess: false });
    expect(
      buildDeployArbitraryOptions(["--path", "--publicAccess"]),
    ).toMatchObject({ path: "--publicAccess", publicAccess: false });
    expect(buildDeployArbitraryOptions(["--publicAccess"])).toMatchObject({
      publicAccess: true,
    });
    expect(
      buildDeployArbitraryOptions(["--appName", "demo", "--publicAccess"]),
    ).toMatchObject({ appName: "demo", publicAccess: true });

    expect(
      buildDeployArbitraryOptions(["--appName", "--databaseSyncConfirm"]),
    ).toMatchObject({
      appName: "--databaseSyncConfirm",
      databaseSyncConfirm: false,
    });
    expect(
      buildDeployArbitraryOptions(["--path", "--databaseSyncConfirm"]),
    ).toMatchObject({
      path: "--databaseSyncConfirm",
      databaseSyncConfirm: false,
    });
    expect(
      buildDeployArbitraryOptions(["--databaseSyncConfirm"]),
    ).toMatchObject({ databaseSyncConfirm: true });
    expect(
      buildDeployArbitraryOptions([
        "--appName",
        "demo",
        "--databaseSyncConfirm",
      ]),
    ).toMatchObject({ appName: "demo", databaseSyncConfirm: true });
  });

  it("returns null for value flags that are absent or last", () => {
    expect(buildDeployArbitraryOptions(["--appName"])).toMatchObject({
      appName: null,
      cwd: null,
      publicAccess: false,
    });
  });
});
