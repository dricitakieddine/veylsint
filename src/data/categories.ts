export interface CategoryMeta {
  id: string;
  name: string;
  shortName: string;
  description: string;
}

export const CATEGORIES: CategoryMeta[] = [
  {
    id: "AI & Agents",
    name: "AI & Agents",
    shortName: "AI & Agents",
    description:
      "Coding agents, local LLM runners, RAG engines, eval suites, and MCP tooling.",
  },
  {
    id: "Automation & No-Code",
    name: "Automation & No-Code",
    shortName: "Automation",
    description:
      "Visual workflow engines, browser automation, low-code builders, and event pipelines.",
  },
  {
    id: "Web Development",
    name: "Web Development",
    shortName: "Web Dev",
    description:
      "Full-stack frameworks, bundlers, auth libraries, edge runtimes, and frontend engines.",
  },
  {
    id: "Design & UI",
    name: "Design & UI",
    shortName: "Design & UI",
    description:
      "Open design tools, headless component primitives, icon systems, and motion libraries.",
  },
  {
    id: "Developer Tools",
    name: "Developer Tools",
    shortName: "DevTools",
    description:
      "Editors, Git workflows, API clients, testing harnesses, and documentation engines.",
  },
  {
    id: "CLI & Terminal",
    name: "CLI & Terminal",
    shortName: "CLI & Shell",
    description:
      "Modern Unix utilities, terminal emulators, multiplexers, prompts, and rich TUIs.",
  },
  {
    id: "Self-Hosted",
    name: "Self-Hosted",
    shortName: "Self-Hosted",
    description:
      "Private photo clouds, home dashboards, media servers, document vaults, and RSS.",
  },
  {
    id: "Productivity & PKM",
    name: "Productivity & PKM",
    shortName: "Productivity",
    description:
      "Local-first notes, infinite whiteboards, command launchers, and focus workflows.",
  },
  {
    id: "Data & Analytics",
    name: "Data & Analytics",
    shortName: "Data & BI",
    description:
      "Privacy-first web analytics, embedded OLAP engines, BI dashboards, and data notebooks.",
  },
  {
    id: "Databases & Backend",
    name: "Databases & Backend",
    shortName: "Databases",
    description:
      "Postgres platforms, single-binary backends, distributed caches, and search engines.",
  },
  {
    id: "Security & Privacy",
    name: "Security & Privacy",
    shortName: "Security",
    description:
      "Vulnerability scanners, secrets detection, password vaults, firewalls, and OSINT tools.",
  },
  {
    id: "Creator Tools",
    name: "Creator Tools",
    shortName: "Creators",
    description:
      "Screen recorders, video/audio studios, slide builders, newsletters, and publishing kits.",
  },
  {
    id: "Free APIs",
    name: "Free APIs",
    shortName: "Free APIs",
    description:
      "Keyless and generous-tier public APIs for weather, geo, finance, media, and security.",
  },
  {
    id: "Learning Resources",
    name: "Learning Resources",
    shortName: "Learning",
    description:
      "Interactive CS curricula, engineering roadmaps, system design guides, and open books.",
  },
  {
    id: "Cloud & DevOps",
    name: "Cloud & DevOps",
    shortName: "Cloud & Ops",
    description:
      "Self-hosted PaaS platforms, reverse proxies, CI runners, observability, and uptime tools.",
  },
  {
    id: "Awesome Lists",
    name: "Awesome Lists",
    shortName: "Awesome Lists",
    description:
      "Foundational meta-directories and peer-curated indexes across software and design.",
  },
];
