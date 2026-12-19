import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate } from 'react-router-dom'
import { ArrowDownUp, BookMarked, Plus } from 'lucide-react'
import { db, type BookRecord } from '../../db/schema'
import { deleteBook } from '../../db/repo'
import { BookCard } from '../../components/books/BookCard'
import { Button } from '../../components/ui/Button'
import { IconButton } from '../../components/ui/IconButton'
import { SearchField } from '../../components/ui/SearchField'
import { EmptyState } from '../../components/ui/EmptyState'
import { Dialog } from '../../components/ui/Dialog'
import { useAddBooks } from '../../components/books/useAddBooks'
import { useToast } from '../../components/ui/Toast'
import { useDebouncedCallback } from '../../lib/hooks'

type SortKey = 'addedAt' | 'title' | 'author' | 'lastReadAt'

const sortLabels: Record<SortKey, string> = {
  addedAt: 'Date added',
  title: 'Title',
  author: 'Author',
  lastReadAt: 'Recently read',
}

export function LibraryPage() {
  const navigate = useNavigate()
  const toast = useToast()
  const addBooks = useAddBooks()
  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [sortKey, setSortKey] = useState<SortKey>('addedAt')
  const [asc, setAsc] = useState(false)
  const [toRemove, setToRemove] = useState<BookRecord | null>(null)

  const debouncedSetQuery = useDebouncedCallback(setDebouncedQuery, 200)

  const books = useLiveQuery(() => db.books.toArray(), [])
  const list = books ?? []

  const filtered = useMemo(() => {
    const q = debouncedQuery.trim().toLowerCase()
    let out = list
    if (q) {
      out = out.filter(
        (b) =>
          b.title.toLowerCase().includes(q) ||
          b.authors.some((a) => a.toLowerCase().includes(q)),
      )
    }
    const dir = asc ? 1 : -1
    return [...out].sort((a, b) => {
      switch (sortKey) {
        case 'title':
          return dir * a.title.localeCompare(b.title)
        case 'author':
          return dir * a.authorSort.localeCompare(b.authorSort)
        case 'lastReadAt':
          return dir * ((a.lastReadAt ?? 0) - (b.lastReadAt ?? 0))
        default:
          return dir * (a.addedAt - b.addedAt)
      }
    })
  }, [list, debouncedQuery, sortKey, asc])
  return (
    <div className="pt-safe">
      <header className="flex items-center justify-between gap-3 pb-4 pt-6">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-ink">
            Library
          </h1>
          <p className="mt-0.5 text-sm text-muted">
            {list.length} book{list.length === 1 ? '' : 's'}
          </p>
        </div>
        <Button
          variant="primary"
          icon={<Plus className="h-4.5 w-4.5" />}
          onClick={addBooks.open}
          disabled={addBooks.busy}
        >
          Add book
        </Button>
      </header>

      {addBooks.input}

      {list.length > 0 && (
        <div className="mb-5 flex flex-wrap items-center gap-2">
          <SearchField
            value={query}
            onChange={(v) => {
              setQuery(v)
              debouncedSetQuery(v)
            }}
            placeholder="Search title or author"
            className="min-w-0 flex-1 basis-44"
            data-testid="library-search"
          />
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <label className="sr-only" htmlFor="sort-select">
              Sort by
            </label>
            <select
              id="sort-select"
              value={sortKey}
              onChange={(e) => setSortKey(e.target.value as SortKey)}
              className="h-10 max-w-36 rounded-field border border-line bg-surface px-2.5 text-sm text-ink focus:border-accent focus:outline-none cursor-pointer"
            >
              {Object.entries(sortLabels).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
            <IconButton
              label={asc ? 'Sort descending' : 'Sort ascending'}
              onClick={() => setAsc((v) => !v)}
              className="border border-line bg-surface"
            >
              <ArrowDownUp className="h-4 w-4" />
            </IconButton>
          </div>
        </div>
      )}

      {list.length === 0 ? (
        <EmptyState
          icon={<BookMarked className="h-7 w-7" />}
          title="Nothing here yet"
          description="Import FB2 files from your device to build your library."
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
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<BookMarked className="h-7 w-7" />}
          title="No matches"
          description={`Nothing found for “${debouncedQuery}”. Try a different search.`}
        />
      ) : (
        <div
          className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4"
          data-testid="book-grid"
        >
          {filtered.map((book) => (
            <BookCard
              key={book.id}
              book={book}
              onOpen={() => navigate(`/reader/${book.id}`)}
              onRemove={() => setToRemove(book)}
            />
          ))}
        </div>
      )}

      <Dialog
        open={toRemove !== null}
        title="Remove book?"
        message={`“${toRemove?.title ?? ''}” will be deleted from this device, along with its bookmarks and reading position. This cannot be undone.`}
        confirmLabel="Remove"
        danger
        onCancel={() => setToRemove(null)}
        onConfirm={async () => {
          if (toRemove) {
            await deleteBook(toRemove.id)
            toast.show(`“${toRemove.title}” removed from your library.`, 'success')
          }
          setToRemove(null)
        }}
      />
    </div>
  )
}