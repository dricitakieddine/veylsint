import { describe, expect, it } from "vitest";
import { ENTRIES } from "../lib/data";
import { editDistance, normalize, searchEntries } from "./search";

describe("search", () => {
  it("normalizes punctuation and accents", () => {
    expect(normalize("Self-Hosted  Photos!")).toBe("self hosted photos");
    expect(normalize("Café")).toBe("cafe");
  });

  it("finds an exact tool name", () => {
    const results = searchEntries(ENTRIES, "ollama");
    expect(results[0]?.entry.name).toBe("Ollama");
  });

  it("tolerates transposed letters across a multi-word query", () => {
    const results = searchEntries(ENTRIES, "olama modle");
    expect(results.length).toBeGreaterThan(0);
    expect(results.some((result) => result.entry.name === "Ollama")).toBe(true);
  });

  it("searches by the job to be done, not just the name", () => {
    const results = searchEntries(ENTRIES, "self host photos");
    expect(results.some((result) => result.entry.name === "Immich")).toBe(true);
  });

  it("ranks a name match above a body match", () => {
    const results = searchEntries(ENTRIES, "supabase");
    expect(results[0]?.entry.name).toBe("Supabase");
  });

  it("returns an empty list for unrelated noise", () => {
    expect(searchEntries(ENTRIES, "zzzzqqqq")).toHaveLength(0);
  });

  it("respects the result limit", () => {
    expect(searchEntries(ENTRIES, "open", 3)).toHaveLength(3);
  });

  it("computes bounded edit distance", () => {
    expect(editDistance("model", "modle")).toBe(1);
    expect(editDistance("model", "model")).toBe(0);
    expect(editDistance("model", "modeling")).toBe(3);
  });
});
