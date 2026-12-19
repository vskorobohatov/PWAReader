import { useRef, useState, type ReactNode } from 'react'
import { Loader2 } from 'lucide-react'
import { importBookFromFile } from '../../db/repo'
import { useToast } from '../ui/Toast'

export interface AddBooksApi {
  open: () => void
  busy: boolean
  input: ReactNode
}

export function useAddBooks(): AddBooksApi {
  const inputRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const toast = useToast()

  const onFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return
    setBusy(true)
    // let the busy state paint before the (synchronous) parse runs
    await new Promise((r) => setTimeout(r, 30))
    let imported = 0
    let duplicates = 0
    const failures: string[] = []
    for (const file of Array.from(files)) {
      try {
        const outcome = await importBookFromFile(file)
        if (outcome.status === 'imported') imported++
        else duplicates++
        if (outcome.warnings.length > 0) {
          toast.show(
            `"${file.name}" imported with ${outcome.warnings.length} warning(s).`,
            'info',
          )
        }
      } catch (e) {
        failures.push(
          `${file.name}: ${e instanceof Error ? e.message : String(e)}`,
        )
      }
    }
    if (imported > 0)
      toast.show(
        imported === 1
          ? 'Book added to your library.'
          : `${imported} books added to your library.`,
        'success',
      )
    if (duplicates > 0)
      toast.show(
        duplicates === 1
          ? 'That book is already in your library.'
          : `${duplicates} books are already in your library.`,
        'info',
      )
    for (const f of failures) toast.show(f, 'error')
    setBusy(false)
    if (inputRef.current) inputRef.current.value = ''
  }

  return {
    busy,
    open: () => inputRef.current?.click(),
    input: (
      <input
        ref={inputRef}
        type="file"
        accept=".fb2,.zip,application/vnd.fb2+zip"
        multiple
        // Off-screen but NOT display:none — iOS Safari refuses to open the
        // file picker for display:none inputs on programmatic click().
        style={{
          position: 'fixed',
          left: -9999,
          top: 0,
          width: 1,
          height: 1,
          opacity: 0,
        }}
        aria-hidden
        tabIndex={-1}
        onChange={(e) => onFiles(e.target.files)}
        data-testid="book-file-input"
      />
    ),
  }
}