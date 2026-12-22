import { describe, it, expect } from "vitest";
import { hashPassword, verifyPassword, hashToken } from "./security.js";
describe("security primitives", () => {
  it("hashes passwords and verifies only the correct password", async () => {
    const hash = await hashPassword("correct-horse-battery");
    expect(hash).not.toBe("correct-horse-battery");
    expect(await verifyPassword("correct-horse-battery", hash)).toBe(true);
    expect(await verifyPassword("incorrect", hash)).toBe(false);
  });
  it("creates stable one-way token digests", () => {
    expect(hashToken("refresh-token")).toBe(hashToken("refresh-token"));
    expect(hashToken("refresh-token")).not.toBe("refresh-token");
  });
});
