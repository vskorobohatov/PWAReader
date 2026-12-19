import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { cn } from '../../lib/cn'

export interface IconButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string
  size?: 'sm' | 'md' | 'lg'
  tone?: 'default' | 'accent' | 'danger'
  children: ReactNode
}

const sizes = {
  sm: 'h-8 w-8',
  md: 'h-10 w-10',
  lg: 'h-11 w-11',
}

export function IconButton({
  label,
  size = 'md',
  tone = 'default',
  className,
  children,
  ...rest
}: IconButtonProps) {
  return (
    <button
      aria-label={label}
      title={label}
      className={cn(
        'inline-flex items-center justify-center rounded-full',
        'transition-colors duration-100 cursor-pointer',
        'disabled:opacity-40 disabled:pointer-events-none',
        tone === 'default' && 'text-ink hover:bg-surface-2',
        tone === 'accent' && 'text-accent hover:bg-accent-soft',
        tone === 'danger' && 'text-danger hover:bg-surface-2',
        sizes[size],
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  )
}