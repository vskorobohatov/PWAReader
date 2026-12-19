import { useEffect, useRef, type RefObject } from 'react'
import type { Block, LinkTarget } from '../../../fb2/ir'
import { BlockView } from '../render/BlockView'

export interface JumpRequest {
  blockIndex: number
  ts: number
}

export interface EngineProps {
  blocks: Block[]
  resourceUrls: Record<string, string>
  onLink: (target: LinkTarget) => void
  onFootnote: (footnoteId: string) => void
  jump: JumpRequest | null
  containerRef: RefObject<HTMLDivElement | null>
  heading?: ChapterHeading
  /** fires when the user scrolls (scroll mode) or turns a page (paged mode) */
  onUserNavigation?: () => void
  /** fires when content is tapped while chrome is hidden — used to reveal it */
  onContentTap?: () => void
}

export interface ChapterHeading {
  title: string
  subtitles: string[]
}

export function ChapterTitle({ heading }: { heading: ChapterHeading }) {
  return (
    <header
      data-testid="chapter-heading"
      className="mb-[1.4em] mt-[0.2em]"
      style={{ breakAfter: 'avoid' }}
    >
      <h1
        className="font-display font-bold"
        style={{ fontSize: '1.25em', lineHeight: 1.3 }}
      >
        {heading.title}
      </h1>
      {heading.subtitles.map((s, i) => (
        <p key={i} className="mt-[0.3em] italic opacity-70" style={{ fontSize: '0.9em' }}>
          {s}
        </p>
      ))}
    </header>
  )
}

export function ScrollReader({
  blocks,
  resourceUrls,
  onLink,
  onFootnote,
  jump,
  containerRef,
  heading,
  initialRatio,
  onRatioChange,
  onUserNavigation,
  onContentTap,
  paddingX,
  paddingY,
}: EngineProps & {
  initialRatio: number
  onRatioChange: (ratio: number) => void
  paddingX: number
  paddingY: number
}) {
  const localRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const el = localRef.current
    if (!el) return
    if (initialRatio > 0.001) {
      el.scrollTop = initialRatio * (el.scrollHeight - el.clientHeight)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!jump) return
    const el = localRef.current?.querySelector(
      `[data-block-index="${jump.blockIndex}"]`,
    )
    el?.scrollIntoView({ block: 'start' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jump?.ts])

  return (
    <div
      ref={(el) => {
        localRef.current = el
        containerRef.current = el
      }}
      data-testid="reader-scroll"
      onScroll={(e) => {
        const el = e.currentTarget
        const max = el.scrollHeight - el.clientHeight
        onRatioChange(max > 0 ? Math.min(1, Math.max(0, el.scrollTop / max)) : 0)
        onUserNavigation?.()
      }}
      onClick={() => onContentTap?.()}
      className="reader-content no-scrollbar h-full overflow-y-auto"
      style={{
        overscrollBehaviorY: 'contain',
        // padding is measured from the screen edge; the auto-hiding chrome
        // overlays the content instead of reserving space for it
        padding: `${paddingY}px ${paddingX}px`,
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
  )
}