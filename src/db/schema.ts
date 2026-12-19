import Dexie, { type Table } from 'dexie'
import type { BookDocument } from '../fb2/ir'

export type ReaderMode = 'scroll' | 'paged'

export interface ReadingProgress {
  chapterIndex: number
  pageIndex: number
  scrollRatio: number
  mode: ReaderMode
  updatedAt: number
}

export interface BookRecord {
  id: string
  title: string
  authors: string[]
  authorSort: string
  fileName: string
  fileHash: string
  fileBlob: Blob
  coverBlob?: Blob
  addedAt: number
  lastReadAt?: number
  progress?: ReadingProgress
  parseWarnings: string[]
}

export interface BookmarkRecord {
  id: string
  bookId: string
  chapterIndex: number
  blockIndex: number
  excerpt: string
  createdAt: number
}

export interface TypographySettings {
  fontFamily: string
  fontSize: number
  lineHeight: number
  letterSpacing: number
  paragraphSpacing: number
  paddingX: number
  paddingY: number
  textColor: string
  backgroundColor: string
}

export interface BookSettingsRecord {
  bookId: string
  typography: TypographySettings
  mode: ReaderMode
}

export interface AppSettings {
  openLastBookOnStart: boolean
  theme: 'light' | 'dark' | 'system'
  defaultMode: ReaderMode
  defaultTypography: TypographySettings
}

export const DEFAULT_TYPOGRAPHY: TypographySettings = {
  fontFamily: "'Literata Variable', Georgia, serif",
  fontSize: 19,
  lineHeight: 1.55,
  letterSpacing: 0,
  paragraphSpacing: 0.9,
  paddingX: 20,
  paddingY: 24,
  textColor: '#2f2a22',
  backgroundColor: '#faf6ec',
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  openLastBookOnStart: false,
  theme: 'system',
  defaultMode: 'scroll',
  defaultTypography: DEFAULT_TYPOGRAPHY,
}

export interface ResourceRecord {
  key: string
  blob: Blob
  mime: string
  byteSize: number
}

export interface ContentRecord {
  bookId: string
  document: BookDocument
}

export interface MetaRecord {
  key: string
  value?: unknown
}

class BookReaderDB extends Dexie {
  books!: Table<BookRecord, string>
  bookContent!: Table<ContentRecord, string>
  bookResources!: Table<ResourceRecord, string>
  bookmarks!: Table<BookmarkRecord, string>
  bookSettings!: Table<BookSettingsRecord, string>
  appSettings!: Table<{ key: string; value: unknown }, string>
  meta!: Table<MetaRecord, string>

  constructor() {
    super('bookreader')
    this.version(1).stores({
      books: 'id, addedAt, lastReadAt, title, fileHash',
      bookContent: 'bookId',
      bookResources: 'key',
      bookmarks: 'id, bookId',
      bookSettings: 'bookId',
      appSettings: 'key',
      meta: 'key',
    })
  }
}

export const db = new BookReaderDB()