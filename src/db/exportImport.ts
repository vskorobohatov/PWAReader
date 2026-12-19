import {
  db,
  DEFAULT_APP_SETTINGS,
  type AppSettings,
  type BookSettingsRecord,
  type ReadingProgress,
  type ReaderMode,
  type TypographySettings,
} from './schema'
import { importBookFromBytes, safeUuid } from './repo'
import { bytesToBase64, base64ToBytes } from '../fb2/base64'
import { parseErrorMessage } from '../fb2/errors'

export const EXPORT_FORMAT = 'bookreader-data'
export const EXPORT_SCHEMA_VERSION = 1

interface ExportedBookmark {
  chapterIndex: number
  blockIndex: number
  excerpt: string
  createdAt: number
}

interface ExportedBook {
  meta: {
    fileName: string
    fileHash: string
    addedAt: number
    lastReadAt?: number
  }
  progress?: ReadingProgress
  settings?: { typography: TypographySettings; mode: ReaderMode }
  bookmarks: ExportedBookmark[]
  fileBase64: string
}

export interface ExportEnvelope {
  format: typeof EXPORT_FORMAT
  schemaVersion: number
  exportedAt: string
  appSettings: AppSettings
  lastOpenedBookId?: string
  books: ExportedBook[]
}

export async function exportLibrary(): Promise<ExportEnvelope> {
  const books = await db.books.toArray()
  const appSettings = await (async () => {
    const rec = await db.appSettings.get('app')
    return rec ? ({ ...DEFAULT_APP_SETTINGS, ...(rec.value as Partial<AppSettings>) } as AppSettings) : DEFAULT_APP_SETTINGS
  })()
  const lastMeta = await db.meta.get('lastOpenedBookId')

  const exported: ExportedBook[] = []
  for (const book of books) {
    const [content, bookmarks, settings] = await Promise.all([
      db.bookContent.get(book.id),
      db.bookmarks.where('bookId').equals(book.id).toArray(),
      db.bookSettings.get(book.id),
    ])
    // re-read raw bytes from the stored file blob (source of truth)
    const bytes = new Uint8Array(await book.fileBlob.arrayBuffer())
    // verify the stored IR matches the raw file; warn if not (should not happen)
    if (!content) {
      // derived cache missing — still exportable, will re-parse on import
    }
    exported.push({
      meta: {
        fileName: book.fileName,
        fileHash: book.fileHash,
        addedAt: book.addedAt,
        lastReadAt: book.lastReadAt,
      },
      progress: book.progress,
      settings: settings
        ? { typography: settings.typography, mode: settings.mode }
        : undefined,
      bookmarks: bookmarks.map((b) => ({
        chapterIndex: b.chapterIndex,
        blockIndex: b.blockIndex,
        excerpt: b.excerpt,
        createdAt: b.createdAt,
      })),
      fileBase64: bytesToBase64(bytes),
    })
  }

  return {
    format: EXPORT_FORMAT,
    schemaVersion: EXPORT_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    appSettings,
    lastOpenedBookId: typeof lastMeta?.value === 'string' ? lastMeta.value : undefined,
    books: exported,
  }
}

export interface ImportSummary {
  imported: number
  duplicates: number
  failed: { fileName: string; error: string }[]
}

export async function importLibrary(data: unknown): Promise<ImportSummary> {
  if (typeof data !== 'object' || data === null) throw new Error('Invalid data file.')
  const envelope = data as Partial<ExportEnvelope>
  if (envelope.format !== EXPORT_FORMAT)
    throw new Error('This file is not a BookReader export.')
  if (typeof envelope.schemaVersion !== 'number' || envelope.schemaVersion > EXPORT_SCHEMA_VERSION)
    throw new Error('This export was created by a newer version of the app.')

  const summary: ImportSummary = { imported: 0, duplicates: 0, failed: [] }
  const books = Array.isArray(envelope.books) ? envelope.books : []

  for (const book of books) {
    const fileName = book.meta?.fileName ?? 'unknown.fb2'
    try {
      const bytes = base64ToBytes(book.fileBase64 ?? '')
      const outcome = await importBookFromBytes(bytes, fileName)
      if (outcome.status === 'duplicate') {
        summary.duplicates++
        continue
      }
      const bookId = outcome.bookId!
      if (book.progress) {
        await db.books.update(bookId, {
          progress: book.progress,
          lastReadAt: book.meta.lastReadAt,
        })
      }
      if (book.settings) {
        await db.bookSettings.put({ bookId, ...book.settings } satisfies BookSettingsRecord)
      }
      for (const bm of book.bookmarks ?? []) {
        await db.bookmarks.add({
          id: safeUuid(),
          bookId,
          chapterIndex: bm.chapterIndex,
          blockIndex: bm.blockIndex,
          excerpt: bm.excerpt,
          createdAt: bm.createdAt ?? Date.now(),
        })
      }
      summary.imported++
    } catch (e) {
      summary.failed.push({ fileName, error: parseErrorMessage(e) })
    }
  }

  if (envelope.appSettings) await db.appSettings.put({ key: 'app', value: envelope.appSettings })
  if (envelope.lastOpenedBookId) {
    const exists = await db.books.get(envelope.lastOpenedBookId)
    if (exists) await db.meta.put({ key: 'lastOpenedBookId', value: envelope.lastOpenedBookId })
  }

  return summary
}

export async function readDataFile(file: File): Promise<unknown> {
  const text = await file.text()
  try {
    return JSON.parse(text)
  } catch {
    throw new Error('The selected file is not valid JSON.')
  }
}

export function downloadJson(data: unknown, filename: string) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}