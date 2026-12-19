import { NavLink, Outlet } from 'react-router-dom'
import { Home, LibraryBig, Settings2 } from 'lucide-react'
import { cn } from '../lib/cn'

const tabs = [
  { to: '/', label: 'Home', icon: Home },
  { to: '/library', label: 'Library', icon: LibraryBig },
  { to: '/settings', label: 'Settings', icon: Settings2 },
]

export function Layout() {
  return (
    <div className="flex min-h-dvh flex-col">
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 pb-24 sm:px-6">
        <Outlet />
      </main>
      <nav
        aria-label="Primary"
        className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/90 backdrop-blur-md"
      >
        <div className="mx-auto flex max-w-4xl">
          {tabs.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                cn(
                  'flex flex-1 flex-col items-center gap-0.5 py-2.5 text-[11px] font-medium transition-colors',
                  isActive ? 'text-accent' : 'text-muted hover:text-ink',
                )
              }
            >
              <Icon className="h-5 w-5" aria-hidden />
              {label}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  )
}