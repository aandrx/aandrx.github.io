export type ProjectItem = {
  slug: string
  title: string
  repo: string
  summary: string
  detail: string
  note?: string
  tag?: string
}

export const PROJECTS: ProjectItem[] = [
  {
    slug: 'voice-plotter',
    title: 'Voice Plotter',
    repo: 'https://github.com/aandrx/voice-plotter',
    summary: 'A pen plotter that writes what you say',
    detail: 'A four-person engineering project that turns speech into handwriting. I built the Arduino firmware, hand-authored stroke font, serial protocol, Python speech front end, and integration tests for the 3-axis plotter.',
    tag: 'Hardware',
  },
  {
    slug: 'bloom',
    note: 'Bloom handles conversation history on the device. It uses an existing OpenBubbles registration, so the setup starts with a working account.',
    title: 'Bloom',
    repo: 'https://github.com/aandrx/bloom',
    summary: 'A keyboard-first terminal messenger',
    detail: 'An experimental messenger you run from source in the terminal. It uses keyboard controls and can restart its messaging engine automatically.',
  },
  {
    title: 'sink',
    slug: 'sink',
    note: 'Imagine editing the same note on your phone and laptop while they’re offline. When they reconnect, Sink lets you compare the versions and decide which one to keep. That decision belongs to the person who wrote the note.',
    repo: 'https://github.com/aandrx/sink',
    summary: 'Obsidian sync with conflict review',
    detail: 'A self-hosted, CouchDB-backed Obsidian sync tool with explicit conflict review and recovery controls. Its stability notes currently recommend keeping the release disabled in a live vault.',
  },
  {
    title: 'Shend',
    slug: 'shend',
    note: 'The bot embeds a compressed video directly in the conversation when it fits the player. For larger files it returns a download link.',
    repo: 'https://github.com/aandrx/shend',
    summary: 'A self-hosted Discord video compressor',
    detail: 'Shend compresses videos for Discord and handles cleanup when a job fails. It ran on a home server. The repository documents the setup.',
  },
  {
    title: 'Webby',
    slug: 'webby',
    note: 'A note about a web page should be there when you return to that page. Switch to a different tab and it should get out of the way. That small interaction is the focus of the prototype.',
    repo: 'https://github.com/jynlee7/webby',
    summary: 'Sticky notes for Mac apps and Chrome',
    detail: 'A work-in-progress notes tool that stays attached to apps and exact web pages.',
  },
  {
    title: 'Hope for Haiti',
    slug: 'hope-for-haiti',
    note: 'A spreadsheet can describe the same supply with differently formatted product codes. My part of the project involved making those codes consistent and helping people spot prices that needed another look before importing a file.',
    repo: 'https://github.com/GTBitsOfGood/hope-for-haiti',
    summary: 'Medical supply pricebook workflows',
    detail: 'A GT Bits of Good client project where I worked on pricebook workflows, CSV review, stale-price handling, and normalized NDC and UPC data.',
    tag: 'Client',
  },
  {
    title: 'Loom',
    slug: 'loom',
    note: 'The ledger records each step of a payment. The interesting question was which agent could move a transaction to its next state and what the ledger needed to show before that move was allowed.',
    repo: 'https://github.com/aandrx/Loom',
    summary: 'Escrow payments and autonomous agents',
    detail: 'A HackNYU 2025 hackathon prototype exploring escrow state transitions, agent coordination, and a typed payment ledger.',
  },
  {
    title: 'HarmonyAPI',
    slug: 'harmonyapi',
    note: 'A search returns the studies alongside a generated analysis. Keeping those parts separate lets readers check a summary against the papers it draws on.',
    repo: 'https://github.com/aandrx/harmonyAPI',
    summary: 'Healthcare literature retrieval',
    detail: 'A hackathon API prototype combining PubMed retrieval, summaries, and rule-based risk scoring. Its public demo endpoint was unavailable when last checked.',
  },
  {
    title: 'palace-tui',
    slug: 'palace-tui',
    note: 'The starting point is a link inside a Markdown file. The prototype reads the links into a local database so you can move from one note to the next using the keyboard.',
    repo: 'https://github.com/aandrx/palace-tui',
    summary: 'A terminal knowledge graph prototype',
    detail: 'Markdown ingestion, SQLite storage, and keyboard-first browsing. Graph rendering and NLP features remain unfinished.',
  },
]

export const MORE_PROJECTS: ProjectItem[] = [
  {
    title: 'Animal Training App',
    slug: 'animal-training-app',
    note: 'The same training log serves two purposes. An owner can follow one animal over time, while an administrator can review activity across the program.',
    repo: 'https://github.com/BoG-Developer-Bootcamp-Spring-26/project3-s26-hork',
    summary: 'A Bits of Good animal training manager',
    detail: 'A team-built animal training management app from the Bits of Good developer bootcamp. Owners manage animal profiles and training logs. Admins review users, animals, and training activity. Built with Next.js, TypeScript, MongoDB, JWT authentication, and Argon2 password hashing.',
  },
  {
    title: 'Continuum',
    slug: 'continuum',
    note: 'A board can keep its state in the browser or use the Flask service to store it in SQLite. The local fallback lets you try the basic workflow without setting up a server.',
    repo: 'https://github.com/aandrx/continuum',
    summary: 'A personal kanban prototype',
    detail: 'A Vue and Flask kanban prototype with Pinia, SQLite, and a localStorage fallback. Authentication and external integrations are planned, not implemented.',
  },
  {
    title: 'Ina',
    slug: 'ina',
    note: 'You can see two generations of Discord commands in the code. The older ones start with a text prefix. The newer slash commands appear directly in Discord’s command menu.',
    repo: 'https://github.com/aandrx/ina-bot',
    summary: 'An unfinished Discord bot',
    detail: 'An early Discord bot with prefix commands, slash commands, UI components, and a partially completed migration to cogs. It has been dormant since 2023.',
  },
  {
    title: 'Spendwise',
    slug: 'spendwise',
    note: 'The public repository contains the showcase site. The team kept the Android application code separate.',
    repo: 'https://github.com/aandrx/spendwise-pages',
    summary: 'Team Android budgeting coursework',
    detail: 'A Georgia Tech CS 2340 team Android budgeting app, documented through a separate Next.js showcase site. I worked on frontend and UX.',
  },
  {
    title: 'Sophitia',
    slug: 'sophitia',
    note: 'One shortcut creates an adjustment layer for a single frame. That saves a trip through the timeline to trim a new layer down to the moment that needs an effect.',
    repo: 'https://github.com/aandrx/sophitia',
    summary: 'An After Effects layer helper',
    detail: 'A single-file After Effects ScriptUI panel for adjustment layers, null parenting, time remap, and single-frame layer work. It is a dormant 2023 script.',
  },
]

export const PROJECT_ENTRIES: ProjectItem[] = [...PROJECTS, ...MORE_PROJECTS]

export function getProject(slug: string): ProjectItem | undefined {
  return PROJECT_ENTRIES.find((project) => project.slug === slug)
}

export function getNextProject(slug: string): ProjectItem | undefined {
  const index = PROJECT_ENTRIES.findIndex((project) => project.slug === slug)
  return index >= 0 ? PROJECT_ENTRIES[index + 1] : undefined
}

export const PROJECT_GROUPS = [
  { title: 'Selected work', entries: PROJECTS },
  { title: 'More work', entries: MORE_PROJECTS },
]
