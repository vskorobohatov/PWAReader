import { useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Download, HardDrive, Upload } from 'lucide-react'
import {
  db,
  DEFAULT_APP_SETTINGS,
  type AppSettings,
  type ReaderMode,
} from '../../db/schema'
import { updateAppSettings } from '../../db/repo'
import {
  downloadJson,
  exportLibrary,
  importLibrary,
  readDataFile,
  type ImportSummary,
} from '../../db/exportImport'
import { ContentWrapper } from '../../components/layout/ContentWrapper'
import { PageHeader } from '../../components/layout/PageHeader'
import { Switch } from '../../components/ui/Switch'
import { SegmentedControl } from '../../components/ui/SegmentedControl'
import { Button } from '../../components/ui/Button'
import { useToast } from '../../components/ui/Toast'
import { Dialog } from '../../components/ui/Dialog'

export function SettingsPage() {
  const toast = useToast()
  const importInputRef = useRef<HTMLInputElement>(null)
  const [pendingImport, setPendingImport] = useState<unknown>(null)
  const [importing, setImporting] = useState(false)
  const [storage, setStorage] = useState<string>('—')

  const settings = useLiveQuery(async () => {
    const rec = await db.appSettings.get('app')
    if (!rec) return DEFAULT_APP_SETTINGS
    return {
      ...DEFAULT_APP_SETTINGS,
      ...(rec.value as Partial<AppSettings>),
    } as AppSettings
  }, [])
  const bookCount = useLiveQuery(() => db.books.count(), []) ?? 0

  useEffect(() => {
    navigator.storage
      ?.estimate?.()
      .then((est) => est.usage != null && setStorage(formatBytes(est.usage)))
      .catch(() => {})
  }, [bookCount])

  const patch = (p: Partial<AppSettings>) => updateAppSettings(p)

  const onExport = async () => {
    try {
      const envelope = await exportLibrary()
      const date = new Date().toISOString().slice(0, 10)
      downloadJson(envelope, `bookreader-export-${date}.json`)
      toast.show(
        `Exported ${envelope.books.length} book${envelope.books.length === 1 ? '' : 's'}.`,
        'success',
      )
    } catch (e) {
      toast.show(`Export failed: ${e instanceof Error ? e.message : e}`, 'error')
    }
  }

  const onImportFile = async (file: File | undefined) => {
    if (!file) return
    try {
      setPendingImport(await readDataFile(file))
    } catch (e) {
      toast.show(e instanceof Error ? e.message : String(e), 'error')
    }
    if (importInputRef.current) importInputRef.current.value = ''
  }

  const runImport = async () => {
    setImporting(true)
    try {
      const summary: ImportSummary = await importLibrary(pendingImport)
      const parts = [`${summary.imported} imported`]
      if (summary.duplicates) parts.push(`${summary.duplicates} duplicate(s) skipped`)
      if (summary.failed.length) parts.push(`${summary.failed.length} failed`)
      toast.show(
        `Import finished — ${parts.join(', ')}.`,
        summary.failed.length ? 'info' : 'success',
      )
      for (const f of summary.failed) toast.show(`${f.fileName}: ${f.error}`, 'error')
    } catch (e) {
      toast.show(`Import failed: ${e instanceof Error ? e.message : e}`, 'error')
    }
    setImporting(false)
    setPendingImport(null)
  }

  const pendingBooks = pendingImport as { books?: unknown[] } | null
  const pendingCount = Array.isArray(pendingBooks?.books)
    ? pendingBooks!.books!.length
    : 0
  return (
    <ContentWrapper>
      <PageHeader title="Settings" />

      <div className="flex flex-col gap-6">
        <Section title="Library">
          <p className="text-sm text-muted">
            Move your library to another device with a single data file — books,
            bookmarks, reading positions and settings are all included.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              icon={<Download className="h-4.5 w-4.5" />}
              onClick={onExport}
              data-testid="export-button"
            >
              Export data
            </Button>
            <Button
              icon={<Upload className="h-4.5 w-4.5" />}
              onClick={() => importInputRef.current?.click()}
              data-testid="import-button"
            >
              Import data
            </Button>
            <input
              ref={importInputRef}
              type="file"
              accept=".json,application/json"
              hidden
              data-testid="import-file-input"
              onChange={(e) => onImportFile(e.target.files?.[0])}
            />
          </div>
        </Section>

        <Section title="Reading">
          <Switch
            id="open-last-switch"
            label="Open last book on start"
            description="Jump straight back into the book you were reading."
            checked={settings?.openLastBookOnStart ?? false}
            onChange={(v) => patch({ openLastBookOnStart: v })}
          />
          <div className="flex items-center justify-between gap-4">
            <span className="text-[15px] font-medium text-ink">
              Default reading view
            </span>
            <SegmentedControl<ReaderMode>
              ariaLabel="Default reading view"
              options={[
                { value: 'scroll', label: 'Scroll' },
                { value: 'paged', label: 'Pages' },
              ]}
              value={settings?.defaultMode ?? 'scroll'}
              onChange={(v) => patch({ defaultMode: v })}
            />
          </div>
        </Section>

        <Section title="Appearance">
          <div className="flex items-center justify-between gap-4">
            <span className="text-[15px] font-medium text-ink">Theme</span>
            <SegmentedControl<AppSettings['theme']>
              ariaLabel="Theme"
              options={[
                { value: 'light', label: 'Light' },
                { value: 'dark', label: 'Dark' },
                { value: 'system', label: 'System' },
              ]}
              value={settings?.theme ?? 'system'}
              onChange={(v) => patch({ theme: v })}
            />
          </div>
        </Section>

        <Section title="About">
          <dl className="grid grid-cols-2 gap-y-2 text-sm">
            <dt className="text-muted">Version</dt>
            <dd className="text-ink">0.1.0</dd>
            <dt className="text-muted">Books stored</dt>
            <dd className="text-ink" data-testid="book-count">
              {bookCount}
            </dd>
            <dt className="text-muted">Storage used</dt>
            <dd className="flex items-center gap-1.5 text-ink">
              <HardDrive className="h-3.5 w-3.5 text-muted" aria-hidden />
              <span data-testid="storage-usage">{storage}</span>
            </dd>
          </dl>
          <p className="text-xs text-muted">
            Works fully offline. Your books never leave this device.
          </p>
        </Section>
      </div>

      <Dialog
        open={pendingImport !== null}
        title="Import library?"
        message={`The file contains ${pendingCount} book${pendingCount === 1 ? '' : 's'}. Books already in your library will be skipped. Your current settings will be replaced by the ones from the file.`}
        confirmLabel={importing ? 'Importing…' : 'Import'}
        onCancel={() => setPendingImport(null)}
        onConfirm={runImport}
      />
    </ContentWrapper>
  )
}

function Section({
  title,
  children,
}: {
  title: string
  children: React.ReactNode
}) {
  return (
    <section className="rounded-card border border-line bg-surface p-4 shadow-card">
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted">
        {title}
      </h2>
      <div className="flex flex-col gap-4">{children}</div>
    </section>
  )
}

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / (1024 * 1024)).toFixed(1)} MB`
}