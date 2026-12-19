import { MoreVertical, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { BookRecord } from '../../db/schema'
import { BookCover } from './BookCover'

export interface BookCardProps {
  book: BookRecord
  onOpen: () => void
  onRemove: () => void
}

export function BookCard({ book, onOpen, onRemove }: BookCardProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!menuOpen) return
    const onClick = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [menuOpen])

  return (
    <div className="group relative flex flex-col">
      <button
        onClick={onOpen}
        aria-label={`Open ${book.title}`}
        className="flex flex-col text-left cursor-pointer"
      >
        <div className="relative aspect-2/3 overflow-hidden rounded-card shadow-card ring-1 ring-black/5 transition-transform duration-150 group-hover:-translate-y-0.5">
          <BookCover book={book} className="h-full w-full" />
          {book.lastReadAt && (
            <span className="absolute bottom-1.5 left-1.5 rounded-full bg-black/45 px-2 py-0.5 text-[10px] font-medium text-white backdrop-blur-sm">
              Reading
            </span>
          )}
        </div>
        <span className="mt-2 line-clamp-2 text-sm font-medium leading-snug text-ink">
          {book.title}
        </span>
        <span className="mt-0.5 line-clamp-1 text-xs text-muted">
          {book.authors.join(', ') || 'Unknown author'}
        </span>
      </button>

      <div ref={menuRef} className="absolute right-1.5 top-1.5">
        <button
          aria-label={`Options for ${book.title}`}
          onClick={() => setMenuOpen((v) => !v)}
          className="rounded-full bg-black/35 p-1.5 text-white opacity-0 backdrop-blur-sm transition-opacity focus-visible:opacity-100 group-hover:opacity-100 max-sm:opacity-100 cursor-pointer"
        >
          <MoreVertical className="h-3.5 w-3.5" />
        </button>
        {menuOpen && (
          <div className="absolute right-0 top-9 z-20 w-40 overflow-hidden rounded-field border border-line bg-surface shadow-pop animate-fade-in">
            <button
              onClick={() => {
                setMenuOpen(false)
                onRemove()
              }}
              className="flex w-full items-center gap-2 px-3 py-2.5 text-sm text-danger hover:bg-surface-2 cursor-pointer"
            >
              <Trash2 className="h-4 w-4" />
              Remove book
            </button>
          </div>
        )}
      </div>
    </div>
  )
}