import { useLiveQuery } from 'dexie-react-hooks'
import { BookmarkPlus, Trash2 } from 'lucide-react'
import { Sheet } from '../../../components/ui/Sheet'
import { Button } from '../../../components/ui/Button'
import { IconButton } from '../../../components/ui/IconButton'
import { db, type BookmarkRecord } from '../../../db/schema'

export interface BookmarksSheetProps {
  open: boolean
  onClose: () => void
  bookId: string | undefined
  canAdd: boolean
  onAdd: () => void
  onJump: (bookmark: BookmarkRecord) => void
  onDelete: (id: string) => void
}

export function BookmarksSheet({
  open,
  onClose,
  bookId,
  canAdd,
  onAdd,
  onJump,
  onDelete,
}: BookmarksSheetProps) {
  const bookmarks = useLiveQuery(
    async () =>
      bookId
        ? db.bookmarks.where('bookId').equals(bookId).sortBy('createdAt')
        : [],
    [bookId],
  )

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Bookmarks"
      footer={
        <Button
          variant="primary"
          full
          icon={<BookmarkPlus className="h-4.5 w-4.5" />}
          onClick={onAdd}
          disabled={!canAdd}
          data-testid="add-bookmark"
        >
          Add bookmark at current position
        </Button>
      }
    >
      {(bookmarks ?? []).length === 0 ? (
        <p className="py-6 text-center text-sm text-muted">
          No bookmarks yet. Tap the button below to save your place.
        </p>
      ) : (
        <ul className="flex flex-col py-1" data-testid="bookmark-list">
          {(bookmarks ?? []).map((bm) => (
            <li key={bm.id} className="flex items-center gap-1">
              <button
                onClick={() => {
                  onJump(bm)
                  onClose()
                }}
                className="flex-1 rounded-field px-2 py-2.5 text-left hover:bg-surface-2 cursor-pointer"
              >
                <span className="block text-[15px] leading-snug text-ink line-clamp-2">
                  {bm.excerpt || `Chapter position ${bm.chapterIndex + 1}`}
                </span>
                <span className="mt-0.5 block text-xs text-muted">
                  {new Date(bm.createdAt).toLocaleDateString()} ·{' '}
                  {new Date(bm.createdAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </button>
              <IconButton
                label="Delete bookmark"
                size="sm"
                tone="danger"
                onClick={() => onDelete(bm.id)}
              >
                <Trash2 className="h-4 w-4" />
              </IconButton>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  )
}