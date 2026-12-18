import { describe, expect, it } from "bun:test";
import { oauthReturnPath } from "../src/lib/oauth-return-path";

describe("oauthReturnPath", () => {
  it("keeps a path inside the app, with its query", () => {
    expect(oauthReturnPath("/.lovable/oauth/consent?authorization_id=abc")).toBe("/.lovable/oauth/consent?authorization_id=abc");
  });
  it("refuses anything that could leave the app", () => {
    for (const bad of ["https://evil.example", "//evil.example", "/\\evil.example", "evil", 5, null]) {
      expect(oauthReturnPath(bad)).toBe("/");
    }
  });
});
