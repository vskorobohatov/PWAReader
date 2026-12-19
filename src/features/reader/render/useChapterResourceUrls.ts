import { useEffect, useMemo, useState } from 'react'
import { db } from '../../../db/schema'
import type { Block, BookDocument } from '../../../fb2/ir'

/**
 * Loads object URLs for all images referenced by one chapter.
 * URLs are revoked when the chapter changes or the reader unmounts,
 * which keeps memory bounded for image-heavy books.
 */
export function useChapterResourceUrls(
  bookId: string | undefined,
  doc: BookDocument | undefined,
  chapterIndex: number,
): Record<string, string> {
  const [urls, setUrls] = useState<Record<string, string>>({})

  const ids = useMemo(() => {
    if (!doc) return []
    const chapter = doc.chapters[chapterIndex]
    if (!chapter) return []
    const out = new Set<string>()
    const collect = (blocks: Block[]) => {
      for (const b of blocks) {
        if (b.type === 'image') out.add(b.resourceId)
        if (b.type === 'poem' && b.epigraph) collect(b.epigraph)
        if (b.type === 'epigraph' || b.type === 'citation') collect(b.blocks)
        if (b.type === 'table')
          for (const row of b.rows)
            for (const cell of row.cells) collect(cell.blocks)
      }
    }
    collect(chapter.blocks)
    return Array.from(out)
  }, [doc, chapterIndex])

  const key = ids.join(',')

  useEffect(() => {
    if (!bookId || !key) {
      setUrls({})
      return
    }
    let cancelled = false
    let created: string[] = []
    const wanted = key.split(',')
    ;(async () => {
      const entries = await Promise.all(
        wanted.map(async (id) => {
          const rec = await db.bookResources.get(`${bookId}:${id}`)
          if (!rec) return null
          const url = URL.createObjectURL(rec.blob)
          created.push(url)
          return [id, url] as const
        }),
      )
      if (cancelled) {
        for (const url of created) URL.revokeObjectURL(url)
        return
      }
      setUrls(
        Object.fromEntries(entries.filter((e): e is readonly [string, string] => e !== null)),
      )
    })()
    return () => {
      cancelled = true
      for (const url of created) URL.revokeObjectURL(url)
      created = []
    }
  }, [bookId, key])

  return urls
}