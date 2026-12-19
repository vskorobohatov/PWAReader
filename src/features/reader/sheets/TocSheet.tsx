import { ListOrdered } from 'lucide-react'
import { Sheet } from '../../../components/ui/Sheet'
import { cn } from '../../../lib/cn'
import type { TocEntry } from '../../../fb2/ir'

export interface TocSheetProps {
  open: boolean
  onClose: () => void
  toc: TocEntry[]
  currentChapterIndex: number
  onSelect: (chapterIndex: number) => void
}

export function TocSheet({
  open,
  onClose,
  toc,
  currentChapterIndex,
  onSelect,
}: TocSheetProps) {
  return (
    <Sheet open={open} onClose={onClose} title="Chapters">
      {toc.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted">
          This book has no chapters.
        </p>
      ) : (
        <ol className="flex flex-col py-1" data-testid="toc-list">
          {toc.map((entry) => {
            const active = entry.chapterIndex === currentChapterIndex
            return (
              <li key={entry.chapterIndex}>
                <button
                  onClick={() => {
                    onSelect(entry.chapterIndex)
                    onClose()
                  }}
                  aria-current={active ? 'true' : undefined}
                  className={cn(
                    'flex w-full items-center gap-2 rounded-field px-2 py-2.5 text-left cursor-pointer',
                    active
                      ? 'bg-accent-soft font-semibold text-ink'
                      : 'text-ink hover:bg-surface-2',
                  )}
                  style={{ paddingLeft: `${8 + entry.depth * 18}px` }}
                >
                  {entry.depth > 0 && (
                    <ListOrdered className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden />
                  )}
                  <span className="line-clamp-2 text-[15px] leading-snug">
                    {entry.title}
                  </span>
                </button>
              </li>
            )
          })}
        </ol>
      )}
    </Sheet>
  )
}