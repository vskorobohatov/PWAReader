import { useEffect, useRef } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, DEFAULT_APP_SETTINGS, type AppSettings } from '../db/schema'
import { ToastProvider } from '../components/ui/Toast'
import { Layout } from './Layout'
import { HomePage } from '../features/home/HomePage'
import { LibraryPage } from '../features/library/LibraryPage'
import { SettingsPage } from '../features/settings/SettingsPage'
import { ReaderPage } from '../features/reader/ReaderPage'
import { useMediaQuery } from '../lib/hooks'

function useAppSettingsLive() {
  return useLiveQuery(async () => {
    const rec = await db.appSettings.get('app')
    if (!rec) return DEFAULT_APP_SETTINGS
    return {
      ...DEFAULT_APP_SETTINGS,
      ...(rec.value as Partial<AppSettings>),
    } as AppSettings
  })
}

// BASE_URL is '/' in dev and the project subpath (e.g. '/PWAReader') on GitHub Pages
const basename = import.meta.env.BASE_URL.replace(/\/+$/, '') || '/'

export function App() {
  return (
    <BrowserRouter basename={basename}>
      <ToastProvider>
        <SystemEffects />
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<HomePage />} />
            <Route path="library" element={<LibraryPage />} />
            <Route path="settings" element={<SettingsPage />} />
          </Route>
          <Route path="reader/:bookId" element={<ReaderPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </ToastProvider>
    </BrowserRouter>
  )
}

function SystemEffects() {
  const settings = useAppSettingsLive()
  const systemDark = useMediaQuery('(prefers-color-scheme: dark)')
  const navigated = useRef(false)
  const navigate = useNavigate()

  const theme = settings?.theme ?? DEFAULT_APP_SETTINGS.theme
  useEffect(() => {
    const dark = theme === 'dark' || (theme === 'system' && systemDark)
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  }, [theme, systemDark])

  // "open last book on start" — runs once per app load
  useEffect(() => {
    if (navigated.current || !settings) return
    navigated.current = true
    if (!settings.openLastBookOnStart) return
    db.meta.get('lastOpenedBookId').then((rec) => {
      const bookId = rec?.value
      if (typeof bookId !== 'string') return
      db.books.get(bookId).then((book) => {
        if (book) navigate(`/reader/${bookId}`, { replace: true })
      })
    })
  }, [settings, navigate])

  return null
}