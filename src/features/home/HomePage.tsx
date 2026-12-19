import { useLiveQuery } from 'dexie-react-hooks'
import { Link, useNavigate } from 'react-router-dom'
import { BookOpen, Library, Plus } from 'lucide-react'
import { db } from '../../db/schema'
import { BookCover } from '../../components/books/BookCover'
import { Button } from '../../components/ui/Button'
import { EmptyState, ProgressBar } from '../../components/ui/EmptyState'
import { useAddBooks } from '../../components/books/useAddBooks'

export function HomePage() {
  const navigate = useNavigate()
  const addBooks = useAddBooks()

  const books = useLiveQuery(() => db.books.orderBy('addedAt').reverse().toArray(), [])
  const lastBook = useLiveQuery(async () => {
    const rec = await db.meta.get('lastOpenedBookId')
    const id = rec?.value
    if (typeof id !== 'string') return undefined
    return db.books.get(id)
  }, [])
  const lastDoc = useLiveQuery(
    async () => (lastBook ? db.bookContent.get(lastBook.id) : undefined),
    [lastBook?.id],
  )

  const list = books ?? []
  const reading = lastBook && lastBook.lastReadAt ? lastBook : undefined
  const totalChapters = lastDoc?.document.chapters.length ?? 0
  const overall =
    reading?.progress && totalChapters > 0
      ? Math.min(
          1,
          (reading.progress.chapterIndex +
            (reading.progress.mode === 'scroll'
              ? reading.progress.scrollRatio
              : 0.5)) /
            totalChapters,
        )
      : 0

  return (
    <div className="pt-safe">
      <header className="flex items-center justify-between pb-6 pt-6">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-ink">
            BookReader
          </h1>
          <p className="mt-0.5 text-sm text-muted">
            {list.length === 0
              ? 'Your pocket library'
              : `${list.length} book${list.length === 1 ? '' : 's'} in your library`}
          </p>
        </div>
      </header>

      {addBooks.input}

      {list.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="h-7 w-7" />}
          title="Start your library"
          description="Add FB2 books from your device. Everything stays offline on this device."
          action={
            <Button
              variant="primary"
              size="lg"
              icon={<Plus className="h-5 w-5" />}
              onClick={addBooks.open}
              disabled={addBooks.busy}
            >
              {addBooks.busy ? 'Importing…' : 'Add book'}
            </Button>
          }
        />
      ) : (
        <div className="flex flex-col gap-8">
          {reading && (
            <section aria-label="Continue reading">
              <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted">
                Continue reading
              </h2>
              <button
                onClick={() => navigate(`/reader/${reading.id}`)}
                className="flex w-full items-center gap-4 rounded-card border border-line bg-surface p-4 text-left shadow-card transition-transform hover:-translate-y-0.5 cursor-pointer"
              >
                <div className="h-24 w-16 shrink-0 overflow-hidden rounded-lg ring-1 ring-black/10">
                  <BookCover book={reading} className="h-full w-full" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-display text-lg font-semibold text-ink">
                    {reading.title}
                  </div>
                  <div className="truncate text-sm text-muted">
                    {reading.authors.join(', ') || 'Unknown author'}
                  </div>
                  <div className="mt-3 flex items-center gap-3">
                    <ProgressBar value={overall} className="flex-1" />
                    <span className="text-xs tabular-nums text-muted">
                      {Math.round(overall * 100)}%
                    </span>
                  </div>
                </div>
              </button>
            </section>
          )}
          <section aria-label="Recently added">
            <div className="mb-3 flex items-baseline justify-between">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">
                Recently added
              </h2>
              <Link
                to="/library"
                className="flex items-center gap-1 text-sm font-medium text-accent hover:underline"
              >
                <Library className="h-4 w-4" />
                Open library
              </Link>
            </div>
            <div className="grid grid-cols-3 gap-4 sm:grid-cols-4 md:grid-cols-6">
              {list.slice(0, 6).map((book) => (
                <button
                  key={book.id}
                  onClick={() => navigate(`/reader/${book.id}`)}
                  className="group flex flex-col text-left cursor-pointer"
                  aria-label={`Open ${book.title}`}
                >
                  <div className="aspect-2/3 overflow-hidden rounded-lg shadow-card ring-1 ring-black/5 transition-transform group-hover:-translate-y-0.5">
                    <BookCover book={book} className="h-full w-full" />
                  </div>
                  <span className="mt-1.5 line-clamp-2 text-xs font-medium leading-snug text-ink">
                    {book.title}
                  </span>
                </button>
              ))}
            </div>
          </section>

          <Button
            variant="secondary"
            icon={<Plus className="h-4.5 w-4.5" />}
            onClick={addBooks.open}
            disabled={addBooks.busy}
            className="self-start"
          >
            {addBooks.busy ? 'Importing…' : 'Add another book'}
          </Button>
        </div>
      )}
    </div>
  )
}