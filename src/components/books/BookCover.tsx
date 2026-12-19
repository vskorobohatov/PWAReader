import { useObjectUrl, hashHue } from '../../lib/hooks'
import type { BookRecord } from '../../db/schema'

export function BookCover({
  book,
  className,
}: {
  book: Pick<BookRecord, 'title' | 'authors' | 'coverBlob'>
  className?: string
}) {
  const url = useObjectUrl(book.coverBlob)

  if (url) {
    return (
      <img
        src={url}
        alt=""
        loading="lazy"
        className={`object-cover ${className ?? ''}`}
      />
    )
  }

  const hue = hashHue(book.title + book.authors.join())
  return (
    <div
      aria-hidden
      className={`flex flex-col justify-between overflow-hidden p-3 ${className ?? ''}`}
      style={{
        background: `linear-gradient(160deg,
          hsl(${hue} 32% 88%) 0%,
          hsl(${hue} 38% 78%) 55%,
          hsl(${hue} 42% 66%) 100%)`,
      }}
    >
      <div>
        <div
          className="font-display text-[13px] font-bold leading-tight text-black/70 line-clamp-3"
          style={{ containerType: 'inline-size' }}
        >
          {book.title}
        </div>
      </div>
      <div className="text-[10px] font-medium uppercase tracking-wide text-black/45 line-clamp-1">
        {book.authors.join(', ') || 'Unknown'}
      </div>
    </div>
  )
}