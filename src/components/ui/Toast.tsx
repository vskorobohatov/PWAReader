import {
  createContext,
  useCallback,
  useContext,
  useState,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { CheckCircle2, AlertTriangle, Info } from 'lucide-react'
import { cn } from '../../lib/cn'

type ToastKind = 'success' | 'error' | 'info'

interface Toast {
  id: number
  kind: ToastKind
  message: string
}

interface ToastApi {
  show: (message: string, kind?: ToastKind) => void
}

const ToastContext = createContext<ToastApi>({ show: () => {} })

export function useToast() {
  return useContext(ToastContext)
}

let nextId = 1

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])

  const show = useCallback((message: string, kind: ToastKind = 'info') => {
    const id = nextId++
    setToasts((t) => [...t, { id, kind, message }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200)
  }, [])

  return (
    <ToastContext.Provider value={{ show }}>
      {children}
      {createPortal(
        <div
          aria-live="polite"
          className="pointer-events-none fixed inset-x-0 bottom-20 z-[60] flex flex-col items-center gap-2 px-4 sm:bottom-6"
        >
          {toasts.map((t) => (
            <div
              key={t.id}
              className={cn(
                'pointer-events-auto flex max-w-md items-start gap-2.5 rounded-card px-4 py-3 shadow-pop animate-toast-in',
                t.kind === 'success' && 'bg-surface text-ink',
                t.kind === 'error' && 'bg-surface text-ink',
                t.kind === 'info' && 'bg-surface text-ink',
              )}
            >
              {t.kind === 'success' && (
                <CheckCircle2 className="mt-0.5 h-4.5 w-4.5 shrink-0 text-accent" />
              )}
              {t.kind === 'error' && (
                <AlertTriangle className="mt-0.5 h-4.5 w-4.5 shrink-0 text-danger" />
              )}
              {t.kind === 'info' && (
                <Info className="mt-0.5 h-4.5 w-4.5 shrink-0 text-muted" />
              )}
              <span className="text-sm leading-snug">{t.message}</span>
            </div>
          ))}
        </div>,
        document.body,
      )}
    </ToastContext.Provider>
  )
}