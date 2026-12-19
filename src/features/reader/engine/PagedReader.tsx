import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from 'react'
import { BlockView } from '../render/BlockView'
import type { JumpRequest, ChapterHeading, EngineProps } from './ScrollReader'
import { ChapterTitle } from './ScrollReader'

export interface PagedPosition {
  page: number
  pages: number
}

export function PagedReader({
  blocks,
  resourceUrls,
  onLink,
  onFootnote,
  jump,
  containerRef,
  heading,
  paddingX,
  paddingY,
  initialPage,
  onPosition,
  onPrevChapter,
  onNextChapter,
  onUserNavigation,
  onContentTap,
}: EngineProps & {
  paddingX: number
  paddingY: number
  initialPage: number
  onPosition: (pos: PagedPosition) => void
  onPrevChapter: () => void
  onNextChapter: () => void
}) {
  const viewportRef = useRef<HTMLDivElement | null>(null)
  const colsRef = useRef<HTMLDivElement | null>(null)
  const [dims, setDims] = useState({ w: 0, h: 0 })
  const [page, setPage] = useState(0)
  const [pages, setPages] = useState(1)
  const restored = useRef(false)
  const touchStart = useRef<{ x: number; y: number } | null>(null)

  // measure viewport
  useLayoutEffect(() => {
    const el = viewportRef.current
    if (!el) return
    containerRef.current = el
    const update = () =>
      setDims({ w: el.clientWidth, h: el.clientHeight })
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [containerRef])

  // count pages (multicol overflow) after fonts settle
  const measure = useCallback(() => {
    const cols = colsRef.current
    if (!cols || dims.w === 0) return
    let total = cols.scrollWidth
    const els = cols.querySelectorAll('[data-block-index]')
    const last = els[els.length - 1] as HTMLElement | undefined
    if (last) {
      const colsRect = cols.getBoundingClientRect()
      total = Math.max(total, last.getBoundingClientRect().right - colsRect.left)
    }
    const stride = dims.w
    const p = Math.max(1, Math.ceil((total - 1) / stride))
    setPages(p)
    if (!restored.current) {
      restored.current = true
      setPage(Math.min(initialPage, p - 1))
    } else {
      setPage((cur) => Math.min(cur, p - 1))
    }
  }, [dims.w, initialPage])

  useEffect(() => {
    let cancelled = false
    document.fonts.ready.then(() => {
      if (!cancelled) measure()
    })
    return () => {
      cancelled = true
    }
  }, [measure, blocks])

  useEffect(() => {
    onPosition({ page, pages })
  }, [page, pages, onPosition])

  const next = useCallback(() => {
    onUserNavigation?.()
    setPage((p) => {
      if (p < pages - 1) return p + 1
      onNextChapter()
      return p
    })
  }, [pages, onNextChapter, onUserNavigation])

  const prev = useCallback(() => {
    onUserNavigation?.()
    setPage((p) => {
      if (p > 0) return p - 1
      onPrevChapter()
      return p
    })
  }, [onPrevChapter, onUserNavigation])

  // keyboard
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      switch (e.key) {
        case 'ArrowRight':
        case 'PageDown':
        case ' ':
          e.preventDefault()
          next()
          break
        case 'ArrowLeft':
        case 'PageUp':
          e.preventDefault()
          prev()
          break
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [next, prev])

  // jump to block: map its x position to a column index
  useEffect(() => {
    if (!jump) return
    const cols = colsRef.current
    if (!cols || dims.w === 0) return
    const el = cols.querySelector(`[data-block-index="${jump.blockIndex}"]`) as HTMLElement | null
    if (!el) return
    const colsRect = cols.getBoundingClientRect()
    const target = Math.max(
      0,
      Math.min(pages - 1, Math.round((el.getBoundingClientRect().left - colsRect.left) / dims.w)),
    )
    restored.current = true
    setPage(target)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jump?.ts])

  const gap = paddingX * 2

  return (
    <div
      ref={viewportRef}
      data-testid="reader-paged"
      className="reader-content relative h-full overflow-hidden"
      style={{
        // padding is measured from the screen edge; the auto-hiding chrome
        // overlays the content instead of reserving space for it
        padding: `${paddingY}px ${paddingX}px`,
      }}
      onClick={() => onContentTap?.()}
      onTouchStart={(e) => {
        const t = e.touches[0]
        touchStart.current = { x: t.clientX, y: t.clientY }
      }}
      onTouchEnd={(e) => {
        const start = touchStart.current
        touchStart.current = null
        if (!start) return
        const t = e.changedTouches[0]
        const dx = t.clientX - start.x
        const dy = t.clientY - start.y
        if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy)) {
          if (dx < 0) next()
          else prev()
        }
      }}
    >
      <div
        ref={colsRef}
        data-page={page}
        data-pages={pages}
        className="h-full transition-transform duration-200 ease-out"
        style={{
          // explicit px width: Chrome resolves `column-width: 100%` unreliably
          columnWidth: `${Math.max(50, dims.w - gap)}px`,
          columnGap: `${gap}px`,
          columnFill: 'auto',
          transform: `translateX(${-page * dims.w}px)`,
          willChange: 'transform',
        }}
      >
        {heading && <ChapterTitle heading={heading} />}
        <BlockView
          blocks={blocks}
          resourceUrls={resourceUrls}
          onLink={onLink}
          onFootnote={onFootnote}
        />
      </div>

      {/* tap zones */}
      <button
        aria-label="Previous page"
        onClick={(e) => {
          e.stopPropagation()
          prev()
        }}
        className="absolute inset-y-0 left-0 w-1/4 cursor-pointer"
        tabIndex={-1}
      />
      <button
        aria-label="Next page"
        onClick={(e) => {
          e.stopPropagation()
          next()
        }}
        className="absolute inset-y-0 right-0 w-1/4 cursor-pointer"
        tabIndex={-1}
      />
    </div>
  )
}