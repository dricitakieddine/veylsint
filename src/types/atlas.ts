export type PricingTier = "free" | "freemium" | "paid" | "open_source";

export type EntryType =
  | "tool"
  | "awesome_list"
  | "app"
  | "platform"
  | "resource"
  | "api";

export interface HowItWorksStep {
  title: string;
  detail: string;
}

export interface HowItWorks {
  summary: string;
  tech_stack: string[];
  steps: HowItWorksStep[];
}

export interface EntrySource {
  name: string;
  url: string;
}

export interface AtlasEntry {
  id: string;
  name: string;
  url: string;
  category: string;
  entry_type: EntryType;
  tags: string[];
  one_liner: string;
  what_it_does: string;
  how_it_works: HowItWorks;
  best_for: string;
  why_awesome: string;
  alternatives: string[];
  pricing: PricingTier;
  is_open_source: boolean;
  github_repo?: string;
  github_stars?: number | null;
  stars_delta_7d?: number | null;
  last_updated?: string | null;
  license?: string | null;
  source: EntrySource;
  weekly_pick?: boolean;
  verified_at: string;
  link_status: "ok" | "unverified" | "dead";
}

export interface AtlasCollection {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  curator_note: string;
  accent: "amber" | "emerald" | "sky" | "rose";
  entry_ids: string[];
}

export interface StackLayer {
  layer_name: string;
  role: string;
  primary_id: string;
  alternative_ids: string[];
  connection_note: string;
}

export interface StackBlueprint {
  id: string;
  title: string;
  goal: string;
  summary: string;
  estimated_cost: string;
  time_to_launch: string;
  layers: StackLayer[];
}
