import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  ArrowLeft,
  Bookmark,
  ListOrdered,
  SlidersHorizontal,
} from 'lucide-react'
import {
  db,
  DEFAULT_TYPOGRAPHY,
  type BookSettingsRecord,
  type BookmarkRecord,
  type ReaderMode,
  type TypographySettings,
} from '../../db/schema'
import {
  addBookmark,
  deleteBookmark,
  getBookSettings,
  saveBookSettings,
  updateProgress,
} from '../../db/repo'
import { parseBookFile } from '../../fb2/parse'
import type { BookDocument, Footnote, LinkTarget } from '../../fb2/ir'
import { IconButton } from '../../components/ui/IconButton'
import { ProgressBar } from '../../components/ui/EmptyState'
import { useToast } from '../../components/ui/Toast'
import { useDebouncedCallback } from '../../lib/hooks'
import { cn } from '../../lib/cn'
import { useChapterResourceUrls } from './render/useChapterResourceUrls'
import { ScrollReader, type JumpRequest } from './engine/ScrollReader'
import { PagedReader } from './engine/PagedReader'
import { TypographySheet } from './sheets/TypographySheet'
import { TocSheet } from './sheets/TocSheet'
import { BookmarksSheet } from './sheets/BookmarksSheet'
import { FootnoteSheet } from './sheets/FootnoteSheet'

type SheetKind = 'toc' | 'bookmarks' | 'typography' | null

interface SavedPos {
  chapterIndex: number
  ratio: number
  page: number
}

export function ReaderPage() {
  const { bookId } = useParams<{ bookId: string }>()
  const navigate = useNavigate()
  const toast = useToast()

  const book = useLiveQuery(
    async () => (bookId ? db.books.get(bookId) : undefined),
    [bookId],
  )

  const [doc, setDoc] = useState<BookDocument | null>(null)
  const [docError, setDocError] = useState<string | null>(null)
  const [settings, setSettings] = useState<BookSettingsRecord | null>(null)
  const [chapterIndex, setChapterIndex] = useState(0)
  const [ratio, setRatio] = useState(0)
  const [pageState, setPageState] = useState({ page: 0, pages: 1 })
  const [savedPos, setSavedPos] = useState<SavedPos | null>(null)
  const [jump, setJump] = useState<JumpRequest | null>(null)
  const [sheet, setSheet] = useState<SheetKind>(null)
  const [footnote, setFootnote] = useState<Footnote | null>(null)

  const containerRef = useRef<HTMLDivElement | null>(null)
  const restoredRef = useRef(false)

  // ---------- auto-hiding chrome ----------

  const [chromeVisible, setChromeVisible] = useState(true)
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  // programmatic scrolls (position restore, jumps) must not count as user scrolling
  const navGraceUntilRef = useRef(0)

  const clearHideTimer = useCallback(() => {
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current)
    hideTimerRef.current = null
  }, [])

  const scheduleHide = useCallback(() => {
    clearHideTimer()
    hideTimerRef.current = setTimeout(() => setChromeVisible(false), 5000)
  }, [clearHideTimer])

  const showChrome = useCallback(() => {
    setChromeVisible(true)
    scheduleHide()
  }, [scheduleHide])

  const hideChrome = useCallback(() => {
    clearHideTimer()
    setChromeVisible(false)
  }, [clearHideTimer])

  const onUserNavigation = useCallback(() => {
    if (Date.now() < navGraceUntilRef.current) return
    hideChrome()
  }, [hideChrome])

  // load parsed document; rebuild from raw bytes if the cache is missing
  useEffect(() => {
    if (!bookId) return
    let cancelled = false
    setDoc(null)
    setDocError(null)
    ;(async () => {
      try {
        const cached = await db.bookContent.get(bookId)
        if (cached) {
          if (!cancelled) setDoc(cached.document)
          return
        }
        const book = await db.books.get(bookId)
        if (!book) return
        const bytes = new Uint8Array(await book.fileBlob.arrayBuffer())
        const parsed = parseBookFile(bytes)
        await db.bookContent.put({ bookId, document: parsed.document })
        if (!cancelled) setDoc(parsed.document)
      } catch (e) {
        if (!cancelled)
          setDocError(e instanceof Error ? e.message : 'Could not open this book.')
      }
    })()
    return () => {
      cancelled = true
    }
  }, [bookId])

  // load per-book settings
  useEffect(() => {
    if (!bookId) return
    let cancelled = false
    getBookSettings(bookId).then((s) => {
      if (!cancelled) setSettings(s)
    })
    return () => {
      cancelled = true
    }
  }, [bookId])

  // restore reading position once
  useEffect(() => {
    if (restoredRef.current || !doc || !book || !settings) return
    restoredRef.current = true
    const p = book.progress
    if (!p) return
    const ci = Math.max(0, Math.min(p.chapterIndex, doc.chapters.length - 1))
    setChapterIndex(ci)
    setSavedPos({
      chapterIndex: ci,
      ratio: settings.mode === 'scroll' ? p.scrollRatio : 0,
      page: settings.mode === 'paged' ? p.pageIndex : 0,
    })
  }, [doc, book, settings])

  const resourceUrls = useChapterResourceUrls(bookId, doc ?? undefined, chapterIndex)
  const mode: ReaderMode = settings?.mode ?? 'scroll'
  const typography: TypographySettings =
    settings?.typography ?? DEFAULT_TYPOGRAPHY
  const totalChapters = doc?.chapters.length ?? 0
  const chapter = doc?.chapters[chapterIndex]
  const chapterTitle =
    doc?.toc.find((t) => t.chapterIndex === chapterIndex)?.title ??
    chapter?.title ??
    ''
  const intra =
    mode === 'scroll'
      ? ratio
      : pageState.pages > 0
        ? pageState.page / pageState.pages
        : 0
  const percent = totalChapters
    ? Math.min(1, (chapterIndex + Math.min(intra, 0.999)) / totalChapters)
    : 0

  // ---------- chrome auto-hide effects ----------

  // a fresh 5s window on mount and after each chapter/mode change
  useEffect(() => {
    navGraceUntilRef.current = Date.now() + 600
    showChrome()
    return clearHideTimer
  }, [chapterIndex, mode, showChrome, clearHideTimer])

  // while a sheet is open the chrome is irrelevant; reveal it on close
  useEffect(() => {
    if (sheet || footnote) {
      clearHideTimer()
      setChromeVisible(true)
    } else {
      showChrome()
    }
  }, [sheet, footnote, showChrome, clearHideTimer])

  // ---------- progress persistence ----------

  const posRef = useRef({ chapterIndex, ratio, page: pageState.page, mode })
  posRef.current = { chapterIndex, ratio, page: pageState.page, mode }

  const saveNow = useCallback(() => {
    if (!bookId || !restoredRef.current) return
    const p = posRef.current
    void updateProgress(bookId, {
      chapterIndex: p.chapterIndex,
      pageIndex: p.page,
      scrollRatio: p.ratio,
      mode: p.mode,
    })
  }, [bookId])

  const debouncedSave = useDebouncedCallback(saveNow, 600)

  useEffect(() => {
    if (restoredRef.current) debouncedSave()
  }, [chapterIndex, ratio, pageState.page, debouncedSave])

  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'hidden') saveNow()
    }
    document.addEventListener('visibilitychange', onVis)
    return () => {
      document.removeEventListener('visibilitychange', onVis)
      saveNow()
    }
  }, [saveNow])

  // ---------- navigation ----------

  const goTo = useCallback(
    (ch: number, blockIndex = 0) => {
      if (!doc) return
      const clamped = Math.max(0, Math.min(ch, doc.chapters.length - 1))
      if (clamped === chapterIndex) {
        if (blockIndex > 0) setJump({ blockIndex, ts: Date.now() })
        return
      }
      setSavedPos(null)
      setChapterIndex(clamped)
      setRatio(0)
      setPageState({ page: 0, pages: 1 })
      setJump(blockIndex > 0 ? { blockIndex, ts: Date.now() } : null)
    },
    [doc, chapterIndex],
  )

  const prevChapter = useCallback(() => goTo(chapterIndex - 1), [goTo, chapterIndex])
  const nextChapter = useCallback(() => goTo(chapterIndex + 1), [goTo, chapterIndex])

  const handleLink = useCallback(
    (target: LinkTarget) => {
      if (target.kind !== 'internal' || !doc) return
      const anchor = doc.anchors[target.anchorId]
      if (anchor && typeof anchor.chapterIndex === 'number' && anchor.chapterIndex >= 0) {
        goTo(anchor.chapterIndex, anchor.blockIndex ?? 0)
      }
    },
    [doc, goTo],
  )

  const handleFootnote = useCallback(
    (id: string) => {
      const fn = doc?.footnotes.find((f) => f.id === id)
      if (fn) setFootnote(fn)
      else toast.show('Footnote content is missing from this book.', 'info')
    },
    [doc, toast],
  )

  // ---------- bookmarks ----------

  const getCurrentBlock = useCallback(() => {
    const container = containerRef.current
    if (!container) return { blockIndex: 0, excerpt: '' }
    const els = Array.from(
      container.querySelectorAll<HTMLElement>('[data-block-index]'),
    )
    if (els.length === 0) return { blockIndex: 0, excerpt: '' }
    let target: HTMLElement | undefined
    if (mode === 'scroll') {
      const top = container.getBoundingClientRect().top + 8
      target = els.find((el) => el.getBoundingClientRect().bottom > top) ?? els[0]
    } else {
      const stride = container.clientWidth
      const cols = container.querySelector<HTMLElement>('[data-pages]')
      const colsLeft = cols
        ? cols.getBoundingClientRect().left + pageState.page * stride
        : container.getBoundingClientRect().left
      target =
        els.find(
          (el) =>
            Math.floor(
              (el.getBoundingClientRect().left - colsLeft + 2) / stride,
            ) === pageState.page,
        ) ?? els[0]
    }
    const blockIndex = Number(target?.getAttribute('data-block-index') ?? 0)
    const excerpt = (target?.textContent ?? '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 90)
    return { blockIndex, excerpt }
  }, [mode, pageState.page])

  const onAddBookmark = useCallback(async () => {
    if (!bookId) return
    const { blockIndex, excerpt } = getCurrentBlock()
    await addBookmark({ bookId, chapterIndex, blockIndex, excerpt })
    toast.show('Bookmark added.', 'success')
  }, [bookId, chapterIndex, getCurrentBlock, toast])

  const onJumpBookmark = useCallback(
    (bm: BookmarkRecord) => goTo(bm.chapterIndex, bm.blockIndex),
    [goTo],
  )

  const onDeleteBookmark = useCallback(
    async (id: string) => {
      await deleteBookmark(id)
      toast.show('Bookmark removed.', 'info')
    },
    [toast],
  )

  // ---------- settings persistence ----------

  const updateTypography = useCallback((patch: Partial<TypographySettings>) => {
    setSettings((s) => {
      if (!s) return s
      const next = { ...s, typography: { ...s.typography, ...patch } }
      void saveBookSettings(next)
      return next
    })
  }, [])

  const updateMode = useCallback((newMode: ReaderMode) => {
    setSettings((s) => {
      if (!s) return s
      const next = { ...s, mode: newMode }
      void saveBookSettings(next)
      return next
    })
    setRatio(0)
    setPageState({ page: 0, pages: 1 })
    setSavedPos(null)
  }, [])

  const resetTypography = useCallback(() => {
    updateTypography({ ...DEFAULT_TYPOGRAPHY })
  }, [updateTypography])

  const handlePosition = useCallback(
    (pos: { page: number; pages: number }) => setPageState(pos),
    [],
  )

  const chapterHeading = chapter
    ? {
        title: chapter.title || chapter.subtitles.join(': ') || 'Untitled',
        subtitles: chapter.title ? chapter.subtitles : [],
      }
    : undefined

  const goBack = useCallback(() => {
    saveNow()
    navigate(-1)
  }, [saveNow, navigate])

  // ---------- render ----------

  if (docError) {
    return (
      <CenteredMessage title="Can't open this book" message={docError} onBack={goBack} />
    )
  }
  if (book === undefined || !doc || !settings) {
    return (
      <div className="flex h-dvh items-center justify-center">
        <div
          className="h-8 w-8 animate-spin rounded-full border-2 border-line border-t-accent"
          role="status"
          aria-label="Loading"
        />
      </div>
    )
  }
  if (book === null) {
    return (
      <CenteredMessage
        title="Book not found"
        message="This book is no longer in your library."
        onBack={goBack}
      />
    )
  }

  const readerStyle = {
    background: typography.backgroundColor,
    color: typography.textColor,
    fontFamily: typography.fontFamily,
    fontSize: `${typography.fontSize}px`,
    lineHeight: typography.lineHeight,
    letterSpacing: `${typography.letterSpacing}em`,
    ['--r-ps' as string]: `${typography.paragraphSpacing}em`,
  } as React.CSSProperties

  return (
    <div
      className="relative h-dvh overflow-hidden"
      data-testid="reader-page"
      data-chrome={chromeVisible ? 'visible' : 'hidden'}
    >
      <header
        className={cn(
          'pt-safe absolute inset-x-0 top-0 z-30 flex items-center gap-0.5',
          'border-b border-line bg-surface/95 px-2 py-1.5 backdrop-blur-sm',
          'transition-transform duration-200 ease-out',
          !chromeVisible && 'pointer-events-none -translate-y-full',
        )}
      >
        <IconButton label="Back to library" onClick={goBack}>
          <ArrowLeft className="h-5 w-5" />
        </IconButton>
        <div className="min-w-0 flex-1 px-2">
          <div className="truncate text-sm font-semibold text-ink">{book.title}</div>
          <div className="truncate text-xs text-muted">
            {chapterTitle || book.authors.join(', ')}
          </div>
        </div>
        <IconButton label="Chapters" onClick={() => setSheet('toc')} data-testid="btn-toc">
          <ListOrdered className="h-5 w-5" />
        </IconButton>
        <IconButton
          label="Bookmarks"
          onClick={() => setSheet('bookmarks')}
          data-testid="btn-bookmarks"
        >
          <Bookmark className="h-5 w-5" />
        </IconButton>
        <IconButton
          label="Reading settings"
          onClick={() => setSheet('typography')}
          data-testid="btn-typography"
        >
          <SlidersHorizontal className="h-5 w-5" />
        </IconButton>
      </header>

      <main className="absolute inset-0" style={readerStyle}>
        {chapter && (
          <div className="h-full">
            {mode === 'scroll' ? (
              <ScrollReader
                key={`scroll-${chapterIndex}`}
                blocks={chapter.blocks}
                resourceUrls={resourceUrls}
                onLink={handleLink}
                onFootnote={handleFootnote}
                jump={jump}
                containerRef={containerRef}
                heading={chapterHeading}
                initialRatio={savedPos?.chapterIndex === chapterIndex ? savedPos.ratio : 0}
                onRatioChange={setRatio}
                onUserNavigation={onUserNavigation}
                onContentTap={showChrome}
                paddingX={typography.paddingX}
                paddingY={typography.paddingY}
              />
            ) : (
              <PagedReader
                key={`paged-${chapterIndex}`}
                blocks={chapter.blocks}
                resourceUrls={resourceUrls}
                onLink={handleLink}
                onFootnote={handleFootnote}
                jump={jump}
                containerRef={containerRef}
                heading={chapterHeading}
                initialPage={savedPos?.chapterIndex === chapterIndex ? savedPos.page : 0}
                onPosition={handlePosition}
                onPrevChapter={prevChapter}
                onNextChapter={nextChapter}
                onUserNavigation={onUserNavigation}
                onContentTap={showChrome}
                paddingX={typography.paddingX}
                paddingY={typography.paddingY}
              />
            )}
          </div>
        )}
      </main>

      <footer
        className={cn(
          'pb-safe absolute inset-x-0 bottom-0 z-30 flex items-center',
          'border-t border-line bg-surface/95 px-3 py-1 backdrop-blur-sm',
          'transition-transform duration-200 ease-out',
          !chromeVisible && 'pointer-events-none translate-y-full',
        )}
      >
        <div className="flex flex-1 items-center gap-2.5">
          <ProgressBar value={percent} className="flex-1" />
          <span
            className="text-right text-xs tabular-nums text-muted"
            data-testid="progress-label"
          >
            {Math.round(percent * 100)}% · {chapterIndex + 1}/{totalChapters}
          </span>
        </div>
      </footer>

      <TocSheet
        open={sheet === 'toc'}
        onClose={() => setSheet(null)}
        toc={doc.toc}
        currentChapterIndex={chapterIndex}
        onSelect={(ci) => goTo(ci, 0)}
      />
      <BookmarksSheet
        open={sheet === 'bookmarks'}
        onClose={() => setSheet(null)}
        bookId={bookId}
        canAdd={Boolean(chapter)}
        onAdd={onAddBookmark}
        onJump={onJumpBookmark}
        onDelete={onDeleteBookmark}
      />
      <TypographySheet
        open={sheet === 'typography'}
        onClose={() => setSheet(null)}
        typography={typography}
        mode={mode}
        onTypographyChange={updateTypography}
        onModeChange={updateMode}
        onReset={resetTypography}
      />
      <FootnoteSheet
        footnote={footnote}
        onClose={() => setFootnote(null)}
        typography={typography}
        resourceUrls={resourceUrls}
        onLink={handleLink}
      />
    </div>
  )
}

function CenteredMessage({
  title,
  message,
  onBack,
}: {
  title: string
  message: string
  onBack: () => void
}) {
  return (
    <div className="flex h-dvh flex-col items-center justify-center gap-3 px-8 text-center">
      <h1 className="font-display text-xl font-semibold text-ink">{title}</h1>
      <p className="max-w-sm text-[15px] text-muted">{message}</p>
      <button
        onClick={onBack}
        className="mt-2 rounded-field bg-accent px-4 py-2 text-sm font-medium text-on-accent cursor-pointer"
      >
        Go back
      </button>
    </div>
  )
}