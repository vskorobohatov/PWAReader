import type {
  Anchor,
  Author,
  Block,
  BookDocument,
  BookMetadata,
  Chapter,
  Footnote,
  Inline,
  InlineStyle,
  LinkTarget,
  ParseDiagnostic,
  ParsedResource,
  ParseResult,
  PoemLine,
  Stanza,
  TableCell,
  TableRow,
} from './ir'
import { ParseError } from './errors'
import { unpackContainer } from './container'
import { decodeXml } from './encoding'
import { base64ToBytes } from './base64'

const XLINK = 'http://www.w3.org/1999/xlink'
const MAX_DEPTH = 20
const MAX_IMAGE_BYTES = 10 * 1024 * 1024
const KNOWN_BLOCK_TAGS = new Set([
  'p', 'poem', 'epigraph', 'citation', 'table', 'image', 'empty-line',
  'subtitle', 'style', 'date',
])

interface Ctx {
  resources: Map<string, ParsedResource>
  anchors: Record<string, Anchor>
  footnoteIds: Set<string>
  diagnostics: ParseDiagnostic[]
  warnedTags: Set<string>
  coverResourceId?: string
}

function warn(ctx: Ctx, message: string) {
  ctx.diagnostics.push({ level: 'warning', message })
}

function children(el: Element, name: string): Element[] {
  const out: Element[] = []
  for (const c of Array.from(el.children)) if (c.localName === name) out.push(c)
  return out
}

function child(el: Element, name: string): Element | undefined {
  for (const c of Array.from(el.children)) if (c.localName === name) return c
  return undefined
}

function textOf(el: Element | undefined | null): string {
  return (el?.textContent ?? '').replace(/\s+/g, ' ').trim()
}

function hrefOf(el: Element): string | undefined {
  return (
    el.getAttributeNS(XLINK, 'href') ??
    el.getAttribute('xlink:href') ??
    el.getAttribute('href') ??
    undefined
  )
}

function collapse(s: string): string {
  return s.replace(/\s+/g, ' ')
}

/** Title text of a <title> element, excluding nested <subtitle> children. */
function titleTextExcluding(titleEl: Element): string {
  let text = ''
  for (const node of Array.from(titleEl.childNodes)) {
    if (node.nodeType === Node.ELEMENT_NODE && (node as Element).localName === 'subtitle')
      continue
    text += node.textContent ?? ''
  }
  return collapse(text).trim()
}

// ---------- resources (embedded images) ----------

function collectBinaries(root: Element, ctx: Ctx) {
  for (const bin of children(root, 'binary')) {
    const id = bin.getAttribute('id')
    if (!id) {
      warn(ctx, 'Skipped a <binary> item without an id.')
      continue
    }
    const mime = (bin.getAttribute('content-type') ?? 'application/octet-stream').trim()
    if (!mime.startsWith('image/')) {
      warn(ctx, `Skipped embedded resource "${id}" (${mime}) — only images are supported.`)
      continue
    }
    try {
      const bytes = base64ToBytes(bin.textContent ?? '')
      if (bytes.byteLength > MAX_IMAGE_BYTES) {
        warn(ctx, `Skipped image "${id}" — larger than 10 MB.`)
        continue
      }
      ctx.resources.set(id, { id, mime, bytes })
    } catch {
      warn(ctx, `Skipped image "${id}" — embedded data is not valid Base64.`)
    }
  }
}

// ---------- metadata ----------

function parseAuthor(el: Element, order: number): Author {
  const firstName = textOf(child(el, 'first')) || undefined
  const middleName = textOf(child(el, 'middle-name')) || undefined
  const lastName = textOf(child(el, 'last-name')) || undefined
  const nickname = textOf(child(el, 'nickname')) || undefined
  const displayName =
    [firstName, middleName, lastName].filter(Boolean).join(' ') ||
    nickname ||
    textOf(el) ||
    'Unknown author'
  return {
    order,
    firstName,
    middleName,
    lastName,
    nickname,
    displayName,
    homePage: textOf(child(el, 'home-page')) || undefined,
    email: textOf(child(el, 'email')) || undefined,
    id: child(el, 'id')?.getAttribute('id') ?? undefined,
    birthday: textOf(child(el, 'birthday')) || undefined,
  }
}

function parseMetadata(root: Element, ctx: Ctx): BookMetadata {
  const desc = child(root, 'description')
  const info = desc ? (child(desc, 'title-info') ?? desc) : undefined

  const title =
    textOf(info && child(info, 'book-title')) ||
    textOf(desc && child(desc, 'title')) ||
    ''

  const authorEls = info ? children(info, 'author') : desc ? children(desc, 'author') : []
  const authors = authorEls.map((el, i) => parseAuthor(el, i))

  const pubEl = info ? child(info, 'publisher') : undefined
  const publisher =
    textOf(pubEl && (child(pubEl, 'publisher-string') ?? pubEl)) || undefined

  const isbn = (info ? children(info, 'isbn') : []).map(textOf).filter(Boolean)

  const genre = (info ? children(info, 'genre') : [])
    .map((g) => textOf(g))
    .flatMap((g) => g.split(/;\s*/))
    .map((g) => g.trim())
    .filter(Boolean)

  const keywords = (info ? children(info, 'keywords') : [])
    .map(textOf)
    .flatMap((k) => k.split(/[,;]\s*/))
    .map((k) => k.trim())
    .filter(Boolean)

  const annotations = (info ?? desc)
    ? children((info ?? desc)!, 'annotation').map(textOf).filter(Boolean)
    : []

  const translators = (info ? children(info, 'translator') : [])
    .map(textOf)
    .filter(Boolean)

  const language = desc?.getAttribute('lang') ?? root.getAttribute('lang') ?? undefined

  const date = textOf(info && child(info, 'date')) || undefined

  return {
    title: title || 'Untitled',
    authors,
    translators,
    annotations,
    genre,
    keywords,
    language,
    publisher,
    isbn,
    date,
    coverResourceId: ctx.coverResourceId,
  }
}

// ---------- inline content ----------

const STYLE_TAGS: Record<string, InlineStyle> = {
  b: 'strong',
  strong: 'strong',
  i: 'italic',
  em: 'emphasis',
  u: 'underline',
  sup: 'sup',
  sub: 'sub',
  strike: 'strikethrough',
  s: 'strikethrough',
  code: 'code',
  big: 'big',
  small: 'small',
}

function parseInlineContainer(el: Element, ctx: Ctx): Inline[] {
  const out: Inline[] = []

  const pushText = (value: string) => {
    const v = collapse(value)
    if (!v) return
    const last = out[out.length - 1]
    if (last && last.type === 'text') last.value += v
    else out.push({ type: 'text', value: v })
  }

  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      pushText(node.textContent ?? '')
      return
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return
    const el = node as Element
    const tag = el.localName

    if (tag === 'br') {
      pushText(' ')
      return
    }

    const style = STYLE_TAGS[tag]
    if (style) {
      const inner = parseInlineContainer(el, ctx)
      if (inner.length) out.push({ type: 'style', style, inlines: inner })
      return
    }

    if (tag === 'a') {
      const target = resolveLink(el, ctx)
      if (target.kind === 'footnote') {
        out.push({
          type: 'footnoteRef',
          footnoteId: target.footnoteId,
          label: collapse(el.textContent ?? '').slice(0, 8) || undefined,
        })
        return
      }
      const inner = parseInlineContainer(el, ctx)
      if (inner.length) out.push({ type: 'link', target, inlines: inner })
      return
    }

    if (tag === 'image') return

    for (const c of Array.from(node.childNodes)) walk(c)
  }

  for (const c of Array.from(el.childNodes)) walk(c)
  trimEdges(out)
  return out
}

function trimEdges(inlines: Inline[]) {
  const first = inlines[0]
  const last = inlines[inlines.length - 1]
  if (first && first.type === 'text') first.value = first.value.replace(/^\s+/, '')
  if (last && last.type === 'text') last.value = last.value.replace(/\s+$/, '')
}

type ResolvedLink = LinkTarget | { kind: 'footnote'; footnoteId: string }

function resolveLink(el: Element, ctx: Ctx): ResolvedLink {
  const href = hrefOf(el)
  if (!href) return { kind: 'unresolved' }
  if (href.startsWith('#')) {
    const id = decodeURIComponent(href.slice(1))
    if (ctx.footnoteIds.has(id)) return { kind: 'footnote', footnoteId: id }
    return { kind: 'internal', anchorId: id }
  }
  if (/^(https?:|mailto:)/i.test(href)) return { kind: 'external', url: href }
  return { kind: 'unresolved' }
}

// ---------- blocks ----------

function parseBlocks(container: Element, ctx: Ctx): Block[] {
  const blocks: Block[] = []
  for (const el of Array.from(container.children)) {
    const tag = el.localName
    switch (tag) {
      case 'p':
        blocks.push({ type: 'paragraph', inlines: parseInlineContainer(el, ctx) })
        break
      case 'poem':
        blocks.push(parsePoem(el, ctx))
        break
      case 'epigraph':
        blocks.push({ type: 'epigraph', blocks: parseBlocks(el, ctx) })
        break
      case 'citation':
        blocks.push({ type: 'citation', blocks: parseBlocks(el, ctx) })
        break
      case 'table':
        blocks.push({ type: 'table', rows: parseTable(el, ctx) })
        break
      case 'image': {
        const href = hrefOf(el)
        const id = href && href.startsWith('#') ? decodeURIComponent(href.slice(1)) : undefined
        const res = id ? ctx.resources.get(id) : undefined
        if (res) {
          blocks.push({
            type: 'image',
            resourceId: res.id,
            alt: el.getAttribute('alt') ?? undefined,
          })
        } else {
          warn(ctx, `Skipped an <image> referencing missing resource "${id ?? '?'}".`)
        }
        break
      }
      case 'empty-line':
        blocks.push({ type: 'emptyLine' })
        break
      case 'subtitle': {
        const t = textOf(el)
        if (t) blocks.push({ type: 'subtitle', text: t })
        break
      }
      case 'title':
      case 'section':
        break
      default:
        if (!ctx.warnedTags.has(tag)) {
          ctx.warnedTags.add(tag)
          warn(ctx, `Unknown element <${tag}> encountered — skipped.`)
        }
    }
  }
  return blocks
}

function parsePoem(el: Element, ctx: Ctx): Block {
  let epigraph: Block[] | undefined
  let author: Inline[] | undefined
  const stanzas: Stanza[] = []

  for (const childEl of Array.from(el.children)) {
    switch (childEl.localName) {
      case 'epigraph':
        epigraph = parseBlocks(childEl, ctx)
        break
      case 'text-author': {
        const t = textOf(childEl)
        if (t) author = [{ type: 'text', value: t }]
        break
      }
      case 'stanza': {
        const lines: PoemLine[] = []
        const stanzaTitle = textOf(child(childEl, 'title')) || undefined
        for (const verse of children(childEl, 'verse')) {
          const canvases = children(verse, 'canvas')
          if (canvases.length) {
            for (const canvas of canvases) {
              const col = Number(canvas.getAttribute('column') ?? 0)
              lines.push({
                inlines: parseInlineContainer(canvas, ctx),
                indent: col > 0 ? col : undefined,
              })
            }
          } else {
            lines.push({ inlines: parseInlineContainer(verse, ctx) })
          }
        }
        if (lines.length) stanzas.push({ subtitle: stanzaTitle, lines })
        break
      }
      case 'p': {
        const inlines = parseInlineContainer(childEl, ctx)
        if (inlines.length) stanzas.push({ lines: [{ inlines }] })
        break
      }
      default:
        break
    }
  }
  return { type: 'poem', epigraph, author, stanzas }
}

function parseTable(el: Element, ctx: Ctx): TableRow[] {
  const rows: TableRow[] = []
  for (const tr of children(el, 'tr')) {
    const cells: TableCell[] = []
    for (const tc of Array.from(tr.children)) {
      if (tc.localName !== 'td' && tc.localName !== 'th') continue
      const colspanAttr = Number(tc.getAttribute('colspan') ?? 1)
      cells.push({
        blocks: parseBlocks(tc, ctx),
        colspan: colspanAttr > 1 ? colspanAttr : undefined,
        isHeader: tc.localName === 'th' || undefined,
      })
    }
    if (cells.length) rows.push({ cells })
  }
  return rows
}

// ---------- sections & bodies ----------

function walkSections(
  bodyEl: Element,
  bodyName: string,
  bodyIndex: number,
  ctx: Ctx,
): { chapters: Chapter[]; toc: Chapter[] } {
  const chapters: Chapter[] = []
  const toc: Chapter[] = []
  let subCounters = 0

  const walk = (section: Element, depth: number, path: string) => {
    if (depth > MAX_DEPTH) {
      warn(ctx, 'Section nesting deeper than 20 levels was flattened into its parent.')
      return
    }
    const idAttr = section.getAttribute('id')
    const nameAttr = section.getAttribute('name') ?? ''
    const titleEl = child(section, 'title')

    const isCover = /cover/i.test(idAttr ?? '') || /cover/i.test(nameAttr)
    if (isCover) {
      const img = child(section, 'image')
      const href = img ? hrefOf(img) : undefined
      const resId = href && href.startsWith('#') ? decodeURIComponent(href.slice(1)) : undefined
      if (resId && ctx.resources.has(resId) && !ctx.coverResourceId) {
        ctx.coverResourceId = resId
      }
      // cover sections are not readable content
      return
    }

    const chapter: Chapter = {
      id: `ch/${bodyIndex}/${path}`,
      sourceId: idAttr ?? undefined,
      title: titleEl ? titleTextExcluding(titleEl) : undefined,
      subtitles: titleEl
        ? children(titleEl, 'subtitle').map(textOf).filter(Boolean)
        : [],
      depth,
      bodyName,
      blocks: [],
    }
    chapters.push(chapter)
    toc.push(chapter)

    for (const c of Array.from(section.children)) {
      if (c.localName === 'section') {
        walk(c, depth + 1, `${path}.${subCounters++}`)
      } else if (c.localName === 'title') {
        continue
      } else {
        chapter.blocks.push(...parseBlocks(wrap(c), ctx))
      }
    }

    if (idAttr) {
      ctx.anchors[idAttr] = { chapterIndex: chapters.indexOf(chapter), blockIndex: 0 }
    }
  }

  for (const s of children(bodyEl, 'section')) walk(s, 0, '0')

  const hasBlocks = Array.from(bodyEl.children).some(
    (c) => c.localName !== 'section' && c.localName !== 'title',
  )
  if (chapters.length === 0 && hasBlocks) {
    const ch: Chapter = {
      id: `ch/${bodyIndex}/implicit`,
      depth: 0,
      bodyName,
      subtitles: [],
      blocks: parseBlocks(bodyEl, ctx),
    }
    chapters.push(ch)
    toc.push(ch)
  }

  return { chapters, toc }
}

function wrap(el: Element): Element {
  return { children: [el] } as unknown as Element
}

function precollectFootnoteIds(notesBody: Element, ctx: Ctx) {
  for (const sec of children(notesBody, 'section')) {
    const id = sec.getAttribute('id')
    if (id) ctx.footnoteIds.add(id)
  }
  const hasLoose = Array.from(notesBody.children).some((c) => c.localName !== 'section')
  if (hasLoose) ctx.footnoteIds.add('notes')
}

function harvestFootnotes(notesBody: Element, ctx: Ctx): Footnote[] {
  const notes: Footnote[] = []
  for (const sec of children(notesBody, 'section')) {
    const id = sec.getAttribute('id')
    if (!id) {
      warn(ctx, 'Skipped a note section without an id.')
      continue
    }
    const blocks: Block[] = []
    for (const c of Array.from(sec.children)) {
      if (c.localName === 'title') continue
      blocks.push(...parseBlocks(wrap(c), ctx))
    }
    notes.push({ id, title: textOf(child(sec, 'title')) || undefined, blocks })
  }
  const loose: Block[] = []
  for (const c of Array.from(notesBody.children)) {
    if (c.localName === 'section') continue
    loose.push(...parseBlocks(wrap(c), ctx))
  }
  if (loose.length) notes.unshift({ id: 'notes', blocks: loose })
  return notes
}

function indexAnchors(root: Element, chapters: Chapter[], ctx: Ctx) {
  const all = root.getElementsByTagName('*')
  for (let i = 0; i < all.length; i++) {
    const el = all[i]
    const id = el.getAttribute('id')
    if (!id || ctx.footnoteIds.has(id) || el.localName === 'binary') continue
    if (el.localName === 'image') {
      for (let ci = 0; ci < chapters.length; ci++) {
        const bi = chapters[ci].blocks.findIndex(
          (b) => b.type === 'image' && b.resourceId === id,
        )
        if (bi >= 0) {
          ctx.anchors[id] = { chapterIndex: ci, blockIndex: bi, resourceId: id }
          break
        }
      }
      continue
    }
    if (el.localName === 'a' && !ctx.anchors[id]) {
      const sec = el.closest('section')
      const secId = sec?.getAttribute('id')
      if (secId && ctx.anchors[secId]) ctx.anchors[id] = { ...ctx.anchors[secId] }
    }
  }
}

// ---------- main entry ----------

export function parseBookFile(bytes: Uint8Array): ParseResult {
  if (bytes.byteLength === 0) throw new ParseError('The file is empty.')
  const xml = unpackContainer(bytes)
  const { text, encoding } = decodeXml(xml)

  const doc = new DOMParser().parseFromString(text, 'text/xml')
  if (doc.getElementsByTagName('parsererror').length > 0) {
    throw new ParseError('Could not parse the file — the XML is malformed.')
  }
  const root = doc.documentElement
  if (!root || root.localName !== 'FictionBook') {
    throw new ParseError(
      `Not a valid FB2 book (expected a <FictionBook> root, found <${root?.localName ?? 'nothing'}>).`,
    )
  }

  const ctx: Ctx = {
    resources: new Map(),
    anchors: {},
    footnoteIds: new Set(),
    diagnostics: [],
    warnedTags: new Set(),
  }

  collectBinaries(root, ctx)

  const bodies = children(root, 'body')
  if (bodies.length === 0)
    throw new ParseError('The book has no content (no <body> elements).')

  // pre-scan notes bodies so inline footnote refs resolve during the main walk
  for (const body of bodies) {
    if ((body.getAttribute('name') ?? '').toLowerCase() === 'notes')
      precollectFootnoteIds(body, ctx)
  }

  const chapters: Chapter[] = []
  const tocChapters: Chapter[] = []
  const footnotes: Footnote[] = []

  let bodyIndex = 0
  for (const body of bodies) {
    const name = body.getAttribute('name') ?? 'main'
    if (name.toLowerCase() === 'notes') {
      footnotes.push(...harvestFootnotes(body, ctx))
      continue
    }
    const { chapters: chs, toc: t } = walkSections(body, name, bodyIndex, ctx)
    chapters.push(...chs)
    tocChapters.push(...t)
    bodyIndex++
  }

  if (chapters.length === 0) throw new ParseError('The book content is empty.')

  const metadata = parseMetadata(root, ctx)
  indexAnchors(root, chapters, ctx)

  let chapterCounter = 0
  const toc = tocChapters.map((ch) => {
    if (ch.depth === 0 && ch.title) chapterCounter++
    const title =
      ch.title ||
      ch.subtitles.join(': ') ||
      (ch.depth === 0 ? `Chapter ${chapterCounter}` : 'Untitled section')
    return { chapterIndex: chapters.indexOf(ch), title, depth: ch.depth }
  })

  const document: BookDocument = {
    format: 'fb2',
    formatVersion: root.getAttribute('version') ?? undefined,
    metadata,
    chapters,
    toc,
    footnotes,
    anchors: ctx.anchors,
  }

  if (encoding !== 'utf-8') {
    ctx.diagnostics.push({ level: 'warning', message: `File decoded as ${encoding}.` })
  }

  return {
    document,
    resources: Array.from(ctx.resources.values()),
    diagnostics: ctx.diagnostics,
  }
}