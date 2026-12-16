import rawEntries from "../data/entries.json";
import rawCollections from "../data/collections.json";
import rawStacks from "../data/stacks.json";
import { CATEGORIES, type CategoryMeta } from "../data/categories";
import type { AtlasCollection, AtlasEntry, StackBlueprint } from "../types/atlas";

export const ENTRIES = rawEntries as unknown as AtlasEntry[];
export const COLLECTIONS = rawCollections as unknown as AtlasCollection[];
export const STACKS = rawStacks as unknown as StackBlueprint[];
export { CATEGORIES };

export const ENTRY_BY_ID = new Map(ENTRIES.map((entry) => [entry.id, entry]));
export const COLLECTION_BY_ID = new Map(COLLECTIONS.map((collection) => [collection.id, collection]));
export const STACK_BY_ID = new Map(STACKS.map((stack) => [stack.id, stack]));
export const CATEGORY_BY_ID = new Map(CATEGORIES.map((category) => [category.id, category]));

export const ALL_TAGS = [...new Set(ENTRIES.flatMap((entry) => entry.tags))]
  .map((tag) => ({ tag, count: ENTRIES.filter((entry) => entry.tags.includes(tag)).length }))
  .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));

export const OPEN_SOURCE_COUNT = ENTRIES.filter((entry) => entry.is_open_source).length;
export const WEEKLY_PICKS = ENTRIES.filter((entry) => entry.weekly_pick);
export const LAST_VERIFIED = ENTRIES.reduce(
  (latest, entry) => (entry.verified_at > latest ? entry.verified_at : latest),
  "2026-12-03"
);

export function getCategory(id: string): CategoryMeta | undefined {
  return CATEGORY_BY_ID.get(id);
}

export function getEntry(id: string | undefined): AtlasEntry | undefined {
  return id ? ENTRY_BY_ID.get(id) : undefined;
}

export function getCollection(id: string | undefined): AtlasCollection | undefined {
  return id ? COLLECTION_BY_ID.get(id) : undefined;
}

export function getStack(id: string | undefined): StackBlueprint | undefined {
  return id ? STACK_BY_ID.get(id) : undefined;
}

export function entriesForCollection(collection: AtlasCollection): AtlasEntry[] {
  return collection.entry_ids.map((id) => ENTRY_BY_ID.get(id)).filter((entry): entry is AtlasEntry => Boolean(entry));
}

export function relatedEntries(entry: AtlasEntry, limit = 3): AtlasEntry[] {
  return ENTRIES.filter((candidate) => candidate.category === entry.category && candidate.id !== entry.id)
    .sort((a, b) => (b.github_stars ?? 0) - (a.github_stars ?? 0))
    .slice(0, limit);
}

export type SortMode = "curated" | "stars" | "recent" | "az";

export function sortEntries(entries: AtlasEntry[], mode: SortMode): AtlasEntry[] {
  const copy = [...entries];
  switch (mode) {
    case "stars":
      return copy.sort((a, b) => (b.github_stars ?? -1) - (a.github_stars ?? -1));
    case "recent":
      return copy.sort((a, b) => (b.last_updated ?? "").localeCompare(a.last_updated ?? ""));
    case "az":
      return copy.sort((a, b) => a.name.localeCompare(b.name));
    case "curated":
    default:
      return copy.sort((a, b) => {
        if (a.weekly_pick !== b.weekly_pick) return Number(b.weekly_pick) - Number(a.weekly_pick);
        return (b.github_stars ?? 0) - (a.github_stars ?? 0);
      });
  }
}

export function isUpdatedRecently(entry: AtlasEntry, days = 90): boolean {
  if (!entry.last_updated) return false;
  const timestamp = new Date(entry.last_updated).getTime();
  if (Number.isNaN(timestamp)) return false;
  return Date.now() - timestamp <= days * 86_400_000;
}

export function trendingEntries(limit = 5): { entries: AtlasEntry[]; measured: boolean } {
  const measured = ENTRIES.some((entry) => (entry.stars_delta_7d ?? 0) > 0);
  if (measured) {
    return {
      measured: true,
      entries: [...ENTRIES]
        .filter((entry) => (entry.stars_delta_7d ?? 0) > 0)
        .sort((a, b) => (b.stars_delta_7d ?? 0) - (a.stars_delta_7d ?? 0))
        .slice(0, limit),
    };
  }
  return {
    measured: false,
    entries: [...ENTRIES]
      .filter((entry) => typeof entry.github_stars === "number")
      .sort((a, b) => {
        const recency = (b.last_updated ?? "").localeCompare(a.last_updated ?? "");
        if (recency !== 0) return recency;
        return (b.github_stars ?? 0) - (a.github_stars ?? 0);
      })
      .sort((a, b) => (b.last_updated ?? "").localeCompare(a.last_updated ?? ""))
      .slice(0, 50)
      .sort((a, b) => (b.github_stars ?? 0) - (a.github_stars ?? 0))
      .slice(0, limit),
  };
}

export function randomGem(excludeId?: string): AtlasEntry {
  const candidates = ENTRIES.filter((entry) => entry.id !== excludeId);
  const weighted = candidates.flatMap((entry) => {
    const weight = entry.weekly_pick ? 3 : 1;
    return Array.from({ length: weight }, () => entry);
  });
  return weighted[Math.floor(Math.random() * weighted.length)] ?? ENTRIES[0];
}
