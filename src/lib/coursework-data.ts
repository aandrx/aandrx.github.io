import source from '@/data/coursework.json'

export type CourseworkStat = {
  value: string
  label: string
  muted?: boolean
}

export type CourseworkBarRow = {
  name: string
  display: string
  tone?: 'base' | 'own'
} & ({ percent: number } | { value: number })

export type CourseworkBars =
  | {
      kind: 'groups'
      caption: string
      groups: { title: string; rows: (CourseworkBarRow & { percent: number })[] }[]
    }
  | {
      kind: 'deviation'
      title: string
      caption: string
      scale: [number, number]
      rows: (CourseworkBarRow & { value: number })[]
    }

export type CourseworkFigureItem = {
  label: string
  tone?: 'own'
  src: string
  alt: string
  width: number
  height: number
}

export type CourseworkFigure = {
  columns: 1 | 2 | 3
  items: CourseworkFigureItem[]
  caption: string
}

export type CourseworkTable = {
  caption: string
  head: string[]
  rows: string[][]
  foot: string[]
}

export type CourseworkArcItem = {
  tag: string
  focus: string
}

export type CourseworkEntry = {
  slug: string
  title: string
  tag: string
  assignment: string
  summary: string
  dek: string
  metaDescription: string
  stats?: CourseworkStat[]
  lede: string[]
  learning: string
  bars?: CourseworkBars
  concept: { heading: string; paras: string[] }
  figures: CourseworkFigure[]
  built: { heading: string; items: string[] }
  staffProvided: string[]
  limits: { heading: string; paras: string[] }
  table?: CourseworkTable
  notes: { paras: string[]; commands: string[] }
}

export type CourseworkPage = {
  course: string
  courseTitle: string
  term: string
  heading: string
  intro: string
  arc: CourseworkArcItem[]
  entries: CourseworkEntry[]
}

const page = source as CourseworkPage

export const COURSEWORK: CourseworkEntry[] = page.entries
export const COURSEWORK_PAGE = {
  course: page.course,
  courseTitle: page.courseTitle,
  term: page.term,
  heading: page.heading,
  intro: page.intro,
  arc: page.arc,
}

const seen = new Set<string>()
for (const entry of COURSEWORK) {
  if (seen.has(entry.slug)) throw new Error(`Duplicate coursework slug: ${entry.slug}`)
  seen.add(entry.slug)
  if (entry.stats && entry.stats.length !== 3) throw new Error(`${entry.slug} must define exactly three headline stats`)
  if (!entry.learning.trim()) throw new Error(`${entry.slug} must state what the assignment taught`)
  if (entry.staffProvided.length === 0) throw new Error(`${entry.slug} must list what the course provided`)
  if (entry.limits.paras.length === 0) throw new Error(`${entry.slug} must state where it breaks`)
  for (const figure of entry.figures) {
    if (figure.items.length % figure.columns !== 0) {
      throw new Error(`${entry.slug} has ${figure.items.length} panels in a ${figure.columns}-column figure`)
    }
  }
  if (entry.bars) {
    const barNameSets = entry.bars.kind === 'groups'
      ? entry.bars.groups.map((group) => group.rows.map((row) => row.name))
      : [entry.bars.rows.map((row) => row.name)]
    for (const names of barNameSets) {
      if (new Set(names).size !== names.length) {
        throw new Error(`${entry.slug} repeats a bar row name inside one block, which would collide as a React key`)
      }
    }
  }
  if (entry.table) {
    const tableKeys = entry.table.rows.map((row) => row[0])
    if (new Set(tableKeys).size !== tableKeys.length) {
      throw new Error(`${entry.slug} repeats a table row label, which would collide as a React key`)
    }
  }
}

export function getCoursework(slug: string): CourseworkEntry | undefined {
  return COURSEWORK.find((entry) => entry.slug === slug)
}

export function getNextCoursework(slug: string): CourseworkEntry | undefined {
  const index = COURSEWORK.findIndex((entry) => entry.slug === slug)
  return index >= 0 ? COURSEWORK[index + 1] : undefined
}
