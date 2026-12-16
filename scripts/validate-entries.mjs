import fs from "node:fs";
import path from "node:path";

const ENTRIES_PATH = path.resolve("src/data/entries.json");
const CATEGORIES_PATH = path.resolve("src/data/categories.ts");

const allowedCategories = [
  "AI & Agents",
  "Automation & No-Code",
  "Web Development",
  "Design & UI",
  "Developer Tools",
  "CLI & Terminal",
  "Self-Hosted",
  "Productivity & PKM",
  "Data & Analytics",
  "Databases & Backend",
  "Security & Privacy",
  "Creator Tools",
  "Free APIs",
  "Learning Resources",
  "Cloud & DevOps",
  "Awesome Lists",
];

const allowedPricing = ["free", "freemium", "paid", "open_source"];
const allowedEntryTypes = ["tool", "awesome_list", "app", "platform", "resource", "api"];

const requiredFields = [
  "id", "name", "url", "category", "entry_type", "tags",
  "one_liner", "what_it_does", "how_it_works", "best_for", "why_awesome",
  "alternatives", "pricing", "is_open_source", "source", "verified_at", "link_status",
];

const requiredHowItWorks = ["summary", "tech_stack", "steps"];
const requiredSource = ["name", "url"];

const entries = JSON.parse(fs.readFileSync(ENTRIES_PATH, "utf8"));

const errors = [];
const seenIds = new Set();
const seenUrls = new Set();

for (const entry of entries) {
  const id = entry.id ?? "<missing>";

  // Required fields
  for (const field of requiredFields) {
    if (entry[field] === undefined || entry[field] === null) {
      errors.push(`${id}: missing required field "${field}"`);
    }
  }

  // Unique id
  if (entry.id) {
    if (seenIds.has(entry.id)) {
      errors.push(`${id}: duplicate id`);
    }
    seenIds.add(entry.id);
  }

  // Unique url
  if (entry.url) {
    if (seenUrls.has(entry.url)) {
      errors.push(`${id}: duplicate url "${entry.url}"`);
    }
    seenUrls.add(entry.url);
  }

  // Category valid
  if (entry.category && !allowedCategories.includes(entry.category)) {
    errors.push(`${id}: invalid category "${entry.category}"`);
  }

  // Entry type valid
  if (entry.entry_type && !allowedEntryTypes.includes(entry.entry_type)) {
    errors.push(`${id}: invalid entry_type "${entry.entry_type}"`);
  }

  // Pricing valid
  if (entry.pricing && !allowedPricing.includes(entry.pricing)) {
    errors.push(`${id}: invalid pricing "${entry.pricing}"`);
  }

  // Alternatives: 2-3 items
  if (entry.alternatives) {
    if (!Array.isArray(entry.alternatives)) {
      errors.push(`${id}: alternatives is not an array`);
    } else if (entry.alternatives.length < 2 || entry.alternatives.length > 3) {
      errors.push(`${id}: alternatives has ${entry.alternatives.length} items (expected 2-3)`);
    }
  }

  // how_it_works steps: 3-5
  if (entry.how_it_works) {
    if (!Array.isArray(entry.how_it_works.steps)) {
      errors.push(`${id}: how_it_works.steps is not an array`);
    } else {
      const steps = entry.how_it_works.steps.length;
      if (steps < 3 || steps > 5) {
        errors.push(`${id}: how_it_works.steps has ${steps} steps (expected 3-5)`);
      }
    }
    for (const field of requiredHowItWorks) {
      if (entry.how_it_works[field] === undefined) {
        errors.push(`${id}: how_it_works missing field "${field}"`);
      }
    }
  }

  // source fields
  if (entry.source) {
    for (const field of requiredSource) {
      if (entry.source[field] === undefined) {
        errors.push(`${id}: source missing field "${field}"`);
      }
    }
  }

  // URL format
  if (entry.url) {
    try {
      new URL(entry.url);
    } catch {
      errors.push(`${id}: invalid URL format "${entry.url}"`);
    }
  }

  // link_status valid
  if (entry.link_status && !["ok", "unverified", "dead"].includes(entry.link_status)) {
    errors.push(`${id}: invalid link_status "${entry.link_status}"`);
  }
}

console.log(`Total entries: ${entries.length}`);
console.log(`Unique ids: ${seenIds.size}`);
console.log(`Unique urls: ${seenUrls.size}`);
console.log("");

if (errors.length > 0) {
  console.log(`VALIDATION FAILED: ${errors.length} errors`);
  for (const err of errors) {
    console.log(`  - ${err}`);
  }
  process.exit(1);
} else {
  console.log("VALIDATION PASSED: no errors");
}
