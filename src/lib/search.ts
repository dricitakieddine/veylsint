import type { AtlasEntry } from "../types/atlas";

const COMBINING_MARKS = /[\u0300-\u036f]/g;

export function normalize(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(COMBINING_MARKS, "")
    .replace(/[^a-z0-9+#.]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenize(value: string): string[] {
  return normalize(value).split(" ").filter(Boolean);
}

/** Bounded optimal-string-alignment distance (includes adjacent transpositions). */
export function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > 2) return 3;
  const rows = a.length + 1;
  const cols = b.length + 1;
  const matrix = Array.from({ length: rows }, (_, row) =>
    Array.from({ length: cols }, (_, col) => (row === 0 ? col : col === 0 ? row : 0))
  );
  for (let i = 1; i < rows; i++) {
    for (let j = 1; j < cols; j++) {
      const substitution = matrix[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1);
      matrix[i][j] = Math.min(substitution, matrix[i - 1][j] + 1, matrix[i][j - 1] + 1);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        matrix[i][j] = Math.min(matrix[i][j], matrix[i - 2][j - 2] + 1);
      }
    }
  }
  return matrix[a.length][b.length];
}

function typoAllowance(token: string): number {
  // Two edits for longer words catches transposed letters ("modle" → "model")
  // without making short, ambiguous queries match half the atlas.
  if (token.length >= 6) return 2;
  if (token.length >= 4) return 1;
  return 0;
}

interface PreparedEntry {
  entry: AtlasEntry;
  name: string;
  category: string;
  tags: string[];
  alternativeNames: string[];
  oneLiner: string;
  prose: string;
  words: string[];
}

const cache = new WeakMap<AtlasEntry[], PreparedEntry[]>();

function prepare(entries: AtlasEntry[]): PreparedEntry[] {
  const cached = cache.get(entries);
  if (cached) return cached;
  const prepared = entries.map((entry) => {
    const name = normalize(entry.name);
    const category = normalize(entry.category);
    const tags = entry.tags.map(normalize);
    const alternativeNames = entry.alternatives.map(normalize);
    const oneLiner = normalize(entry.one_liner);
    const prose = normalize(
      [entry.what_it_does, entry.best_for, entry.why_awesome, entry.how_it_works.summary].join(" ")
    );
    const words = [
      ...new Set(
        tokenize(
          [entry.name, entry.category, ...entry.tags, ...entry.alternatives, entry.one_liner, entry.what_it_does].join(
            " "
          )
        )
      ),
    ];
    return { entry, name, category, tags, alternativeNames, oneLiner, prose, words };
  });
  cache.set(entries, prepared);
  return prepared;
}

function tokenScore(token: string, item: PreparedEntry): number {
  if (item.name === token) return 120;
  if (item.name.startsWith(token)) return 100;
  if (item.name.split(" ").some((word) => word.startsWith(token))) return 86;
  if (item.name.includes(token)) return 72;
  if (item.tags.includes(token)) return 62;
  if (item.tags.some((tag) => tag.startsWith(token))) return 52;
  if (item.category.split(" ").some((word) => word.startsWith(token))) return 44;
  if (item.alternativeNames.some((alt) => alt.startsWith(token))) return 38;
  if (item.oneLiner.includes(token)) return 30;
  if (item.prose.includes(token)) return 14;

  const allowance = typoAllowance(token);
  if (allowance > 0) {
    for (const word of item.name.split(" ")) {
      if (Math.abs(word.length - token.length) > allowance) continue;
      const distance = editDistance(token, word);
      if (distance <= allowance) return 44 - distance * 4;
    }
    for (const word of item.words) {
      if (Math.abs(word.length - token.length) > allowance) continue;
      const distance = editDistance(token, word);
      if (distance <= allowance) return 34 - distance * 4;
    }
  }
  return 0;
}

export function scoreEntry(query: string, entry: AtlasEntry, preparedItem?: PreparedEntry): number {
  const normalizedQuery = normalize(query);
  if (!normalizedQuery) return 0;
  const item = preparedItem ?? prepare([entry])[0];
  const tokens = normalizedQuery.split(" ").filter(Boolean);
  let total = 0;
  for (const token of tokens) {
    const score = tokenScore(token, item);
    if (score === 0) return 0;
    total += score;
  }
  if (item.name === normalizedQuery) total += 180;
  if (item.name.startsWith(normalizedQuery)) total += 70;
  if (item.oneLiner.includes(normalizedQuery)) total += 35;
  if (item.tags.includes(normalizedQuery)) total += 45;
  return total;
}

export interface SearchResult {
  entry: AtlasEntry;
  score: number;
}

export function searchEntries(entries: AtlasEntry[], query: string, limit = 20): SearchResult[] {
  if (!normalize(query)) return [];
  const prepared = prepare(entries);
  return prepared
    .map((item) => ({ entry: item.entry, score: scoreEntry(query, item.entry, item) }))
    .filter((result) => result.score > 0)
    .sort((a, b) => b.score - a.score || a.entry.name.localeCompare(b.entry.name))
    .slice(0, limit);
}
