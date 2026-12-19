export interface Author {
  order: number
  firstName?: string
  middleName?: string
  lastName?: string
  nickname?: string
  displayName: string
  homePage?: string
  email?: string
  id?: string
  birthday?: string
}

export interface BookMetadata {
  title: string
  authors: Author[]
  translators: string[]
  annotations: string[]
  genre: string[]
  keywords: string[]
  language?: string
  publisher?: string
  isbn: string[]
  date?: string
  coverResourceId?: string
}

export interface BookDocument {
  format: 'fb2'
  formatVersion?: string
  metadata: BookMetadata
  chapters: Chapter[]
  toc: TocEntry[]
  footnotes: Footnote[]
  anchors: Record<string, Anchor>
}

export interface Anchor {
  chapterIndex?: number
  blockIndex?: number
  resourceId?: string
}

export interface TocEntry {
  chapterIndex: number
  title: string
  depth: number
}

export interface Chapter {
  id: string
  sourceId?: string
  title?: string
  subtitles: string[]
  depth: number
  bodyName: string
  blocks: Block[]
}

export interface Footnote {
  id: string
  title?: string
  blocks: Block[]
}

export type Block =
  | { type: 'paragraph'; inlines: Inline[] }
  | {
      type: 'poem'
      epigraph?: Block[]
      author?: Inline[]
      stanzas: Stanza[]
    }
  | { type: 'epigraph'; blocks: Block[] }
  | { type: 'citation'; blocks: Block[] }
  | { type: 'subtitle'; text: string }
  | { type: 'table'; rows: TableRow[] }
  | { type: 'image'; resourceId: string; alt?: string }
  | { type: 'emptyLine' }

export interface Stanza {
  subtitle?: string
  lines: PoemLine[]
}

export interface PoemLine {
  inlines: Inline[]
  indent?: number
}

export interface TableRow {
  cells: TableCell[]
}

export interface TableCell {
  blocks: Block[]
  colspan?: number
  isHeader?: boolean
}

export type Inline =
  | { type: 'text'; value: string }
  | { type: 'style'; style: InlineStyle; inlines: Inline[] }
  | { type: 'link'; target: LinkTarget; inlines: Inline[] }
  | { type: 'footnoteRef'; footnoteId: string; label?: string }

export type InlineStyle =
  | 'strong'
  | 'emphasis'
  | 'italic'
  | 'underline'
  | 'strikethrough'
  | 'code'
  | 'sup'
  | 'sub'
  | 'big'
  | 'small'

export type LinkTarget =
  | { kind: 'internal'; anchorId: string }
  | { kind: 'external'; url: string }
  | { kind: 'unresolved' }

export interface ParseDiagnostic {
  level: 'warning' | 'error'
  message: string
}

export interface ParsedResource {
  id: string
  mime: string
  bytes: Uint8Array
}

export interface ParseResult {
  document: BookDocument
  resources: ParsedResource[]
  diagnostics: ParseDiagnostic[]
}