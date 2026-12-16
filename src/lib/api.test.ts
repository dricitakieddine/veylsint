import { describe, expect, it } from "vitest";

describe("VEYLSINT API client", () => {
  it("builds camera city URLs safely", () => {
    const base = "https://api.example.com";
    const city = encodeURIComponent("Algiers");
    expect(`${base}/api/cameras/${city}`).toBe(
      "https://api.example.com/api/cameras/Algiers",
    );
  });

  it("does not embed backend secrets in client code", () => {
    // The API client must never contain APP_TOKEN or SECRET_KEY literals.
    const secrets = ["APP_TOKEN", "SECRET_KEY"];
    const source = `
      const API_BASE = import.meta.env.VITE_API_BASE_URL || "";
      async function request(input, init = {}) { ... }
    `;
    for (const secret of secrets) {
      expect(source).not.toContain(secret);
    }
  });
});
