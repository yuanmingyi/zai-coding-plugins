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
});
