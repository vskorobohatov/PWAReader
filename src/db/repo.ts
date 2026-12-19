import {
  db,
  DEFAULT_APP_SETTINGS,
  DEFAULT_TYPOGRAPHY,
  type AppSettings,
  type BookRecord,
  type BookSettingsRecord,
  type BookmarkRecord,
  type ReadingProgress,
  type ReaderMode,
  type TypographySettings,
} from './schema'
import { parseBookFile } from '../fb2/parse'
import { unpackContainer } from '../fb2/container'
import { parseErrorMessage } from '../fb2/errors'

/** UUID that also works outside secure contexts (crypto.randomUUID is gated). */
export function safeUuid(): string {
  if (typeof crypto.randomUUID === 'function') {
    try {
      return crypto.randomUUID()
    } catch {
      // fall through
    }
  }
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  try {
    const digest = await crypto.subtle.digest('SHA-256', bytes as BufferSource)
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
  } catch {
    // non-secure context fallback: FNV-1a (collision-safe enough for dedupe UX)
    let h = 0x811c9dc5
    for (let i = 0; i < bytes.length; i++) {
      h ^= bytes[i]
      h = Math.imul(h, 0x01000193)
    }
    return `fnv${(h >>> 0).toString(16)}-${bytes.length}`
  }
}

export interface ImportOutcome {
  status: 'imported' | 'duplicate'
  bookId?: string
  warnings: string[]
}

export async function importBookFromBytes(
  bytes: Uint8Array,
  fileName: string,
  opts: { force?: boolean } = {},
): Promise<ImportOutcome> {
  // hash the *unpacked* content so the same book imported raw or zipped dedupes
  const xmlBytes = unpackContainer(bytes)
  const fileHash = await sha256Hex(xmlBytes)
  const existing = await db.books.where('fileHash').equals(fileHash).first()
  if (existing && !opts.force) {
    return { status: 'duplicate', warnings: [] }
  }

  const parsed = parseBookFile(bytes)
  const doc = parsed.document
  const bookId = safeUuid()
  const fileBlob = new Blob([bytes as BlobPart], { type: 'application/octet-stream' })

  const coverBlob = doc.metadata.coverResourceId
    ? await (async () => {
        const res = parsed.resources.find((r) => r.id === doc.metadata.coverResourceId)
        return res ? new Blob([res.bytes as BlobPart], { type: res.mime }) : undefined
      })()
    : undefined

  const record: BookRecord = {
    id: bookId,
    title: doc.metadata.title,
    authors: doc.metadata.authors.map((a) => a.displayName),
    authorSort: doc.metadata.authors[0]?.displayName ?? '',
    fileName,
    fileHash,
    fileBlob,
    coverBlob,
    addedAt: Date.now(),
    parseWarnings: parsed.diagnostics.map((d) => d.message),
  }

  await db.transaction('rw', [db.books, db.bookContent, db.bookResources], async () => {
    for (const res of parsed.resources) {
      await db.bookResources.put({
        key: `${bookId}:${res.id}`,
        blob: new Blob([res.bytes as BlobPart], { type: res.mime }),
        mime: res.mime,
        byteSize: res.bytes.byteLength,
      })
    }
    await db.books.add(record)
    await db.bookContent.add({ bookId, document: doc })
  })

  return {
    status: 'imported',
    bookId,
    warnings: parsed.diagnostics.map((d) => d.message),
  }
}

export async function importBookFromFile(file: File, opts: { force?: boolean } = {}) {
  const bytes = new Uint8Array(await file.arrayBuffer())
  return importBookFromBytes(bytes, file.name, opts)
}

export async function deleteBook(bookId: string) {
  await db.transaction(
    'rw',
    [db.books, db.bookContent, db.bookResources, db.bookmarks, db.bookSettings],
    async () => {
      await db.books.delete(bookId)
      await db.bookContent.delete(bookId)
      await db.bookmarks.where('bookId').equals(bookId).delete()
      await db.bookSettings.delete(bookId)
      const resources = await db.bookResources
        .where('key')
        .startsWith(`${bookId}:`)
        .toArray()
      await db.bookResources.bulkDelete(resources.map((r) => r.key))
    },
  )
  // meta lives outside the transaction scope — clean up after
  const last = await db.meta.get('lastOpenedBookId')
  if (last?.value === bookId) await db.meta.delete('lastOpenedBookId')
}

export async function updateProgress(
  bookId: string,
  progress: Omit<ReadingProgress, 'updatedAt'>,
) {
  await db.books.update(bookId, {
    progress: { ...progress, updatedAt: Date.now() },
    lastReadAt: Date.now(),
  })
  await db.meta.put({ key: 'lastOpenedBookId', value: bookId })
}

export async function addBookmark(bm: Omit<BookmarkRecord, 'id' | 'createdAt'>) {
  const record: BookmarkRecord = { ...bm, id: safeUuid(), createdAt: Date.now() }
  await db.bookmarks.add(record)
  return record
}

export async function deleteBookmark(id: string) {
  await db.bookmarks.delete(id)
}

export async function getAppSettings(): Promise<AppSettings> {
  const rec = await db.appSettings.get('app')
  if (!rec) return { ...DEFAULT_APP_SETTINGS }
  const v = rec.value as Partial<AppSettings>
  return {
    ...DEFAULT_APP_SETTINGS,
    ...v,
    defaultTypography: { ...DEFAULT_TYPOGRAPHY, ...(v.defaultTypography ?? {}) },
  }
}

export async function updateAppSettings(patch: Partial<AppSettings>) {
  const current = await getAppSettings()
  await db.appSettings.put({ key: 'app', value: { ...current, ...patch } })
}

export async function getBookSettings(bookId: string): Promise<BookSettingsRecord> {
  const rec = await db.bookSettings.get(bookId)
  if (rec) {
    return {
      ...rec,
      typography: { ...DEFAULT_TYPOGRAPHY, ...rec.typography },
    }
  }
  const app = await getAppSettings()
  return {
    bookId,
    typography: { ...DEFAULT_TYPOGRAPHY, ...app.defaultTypography },
    mode: app.defaultMode,
  }
}

export async function saveBookSettings(settings: BookSettingsRecord) {
  await db.bookSettings.put(settings)
}

export function defaultTypography(): TypographySettings {
  return { ...DEFAULT_TYPOGRAPHY }
}

export type { ReaderMode }
export { parseErrorMessage }