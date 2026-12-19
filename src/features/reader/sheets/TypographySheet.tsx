import { RotateCcw } from 'lucide-react'
import { Sheet } from '../../../components/ui/Sheet'
import { Slider } from '../../../components/ui/Slider'
import { SegmentedControl } from '../../../components/ui/SegmentedControl'
import { Button } from '../../../components/ui/Button'
import { cn } from '../../../lib/cn'
import type { ReaderMode, TypographySettings } from '../../../db/schema'

export const FONT_OPTIONS = [
  { label: 'Literata', value: "'Literata Variable', Georgia, serif" },
  { label: 'Lora', value: "'Lora', Georgia, serif" },
  { label: 'PT Serif', value: "'PT Serif', Georgia, serif" },
  { label: 'Merriweather', value: "'Merriweather', Georgia, serif" },
  { label: 'System', value: 'Georgia, "Times New Roman", serif' },
]

const BG_PRESETS = [
  { name: 'Paper', value: '#faf6ec' },
  { name: 'White', value: '#ffffff' },
  { name: 'Sepia', value: '#f4e7cf' },
  { name: 'Sage', value: '#e9efe2' },
  { name: 'Night', value: '#1a1712' },
  { name: 'Ink', value: '#10131a' },
]

const TEXT_PRESETS = [
  { name: 'Ink', value: '#2f2a22' },
  { name: 'Coffee', value: '#4e342e' },
  { name: 'Slate', value: '#37474f' },
  { name: 'Cream', value: '#f0e9db' },
  { name: 'Fog', value: '#c9d1d9' },
]

export interface TypographySheetProps {
  open: boolean
  onClose: () => void
  typography: TypographySettings
  mode: ReaderMode
  onTypographyChange: (patch: Partial<TypographySettings>) => void
  onModeChange: (mode: ReaderMode) => void
  onReset: () => void
}

export function TypographySheet({
  open,
  onClose,
  typography: t,
  mode,
  onTypographyChange,
  onModeChange,
  onReset,
}: TypographySheetProps) {
  return (
    <Sheet open={open} onClose={onClose} title="Reading settings">
      <div className="flex flex-col gap-5 pb-2">
        <div className="flex items-center justify-between gap-4">
          <span className="text-sm font-medium text-ink">View</span>
          <SegmentedControl<ReaderMode>
            ariaLabel="Reading view"
            options={[
              { value: 'scroll', label: 'Scroll' },
              { value: 'paged', label: 'Pages' },
            ]}
            value={mode}
            onChange={onModeChange}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-ink">Font</span>
          <div className="grid grid-cols-2 gap-1.5">
            {FONT_OPTIONS.map((font) => (
              <button
                key={font.value}
                onClick={() => onTypographyChange({ fontFamily: font.value })}
                aria-pressed={t.fontFamily === font.value}
                className={cn(
                  'rounded-field border px-3 py-2 text-left text-[15px] cursor-pointer',
                  t.fontFamily === font.value
                    ? 'border-accent bg-accent-soft text-ink'
                    : 'border-line bg-surface text-muted hover:text-ink',
                )}
                style={{ fontFamily: font.value }}
              >
                {font.label}
              </button>
            ))}
          </div>
        </div>

        <Slider
          label="Font size"
          value={t.fontSize}
          min={13}
          max={30}
          step={1}
          display={`${t.fontSize}px`}
          onChange={(v) => onTypographyChange({ fontSize: v })}
          data-testid="slider-font-size"
        />
        <Slider
          label="Line spacing"
          value={t.lineHeight}
          min={1.1}
          max={2.4}
          step={0.05}
          display={t.lineHeight.toFixed(2)}
          onChange={(v) => onTypographyChange({ lineHeight: v })}
          data-testid="slider-line-height"
        />
        <Slider
          label="Letter spacing"
          value={t.letterSpacing}
          min={-0.03}
          max={0.2}
          step={0.005}
          display={`${t.letterSpacing.toFixed(3)}em`}
          onChange={(v) => onTypographyChange({ letterSpacing: v })}
          data-testid="slider-letter-spacing"
        />
        <Slider
          label="Paragraph spacing"
          value={t.paragraphSpacing}
          min={0}
          max={2.5}
          step={0.1}
          display={`${t.paragraphSpacing.toFixed(1)}em`}
          onChange={(v) => onTypographyChange({ paragraphSpacing: v })}
          data-testid="slider-paragraph-spacing"
        />
        <Slider
          label="Horizontal padding"
          value={t.paddingX}
          min={4}
          max={80}
          step={2}
          display={`${t.paddingX}px`}
          onChange={(v) => onTypographyChange({ paddingX: v })}
          data-testid="slider-padding-x"
        />
        <Slider
          label="Vertical padding"
          value={t.paddingY}
          min={4}
          max={96}
          step={2}
          display={`${t.paddingY}px`}
          onChange={(v) => onTypographyChange({ paddingY: v })}
          data-testid="slider-padding-y"
        />

        <ColorRow
          label="Text color"
          presets={TEXT_PRESETS}
          value={t.textColor}
          onChange={(v) => onTypographyChange({ textColor: v })}
          testId="text-color"
        />
        <ColorRow
          label="Background"
          presets={BG_PRESETS}
          value={t.backgroundColor}
          onChange={(v) => onTypographyChange({ backgroundColor: v })}
          testId="background-color"
        />

        <Button
          variant="ghost"
          icon={<RotateCcw className="h-4 w-4" />}
          onClick={onReset}
          className="self-start"
        >
          Reset to defaults
        </Button>
      </div>
    </Sheet>
  )
}

function ColorRow({
  label,
  presets,
  value,
  onChange,
  testId,
}: {
  label: string
  presets: { name: string; value: string }[]
  value: string
  onChange: (v: string) => void
  testId: string
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm font-medium text-ink">{label}</span>
      <div className="flex flex-wrap items-center gap-2">
        {presets.map((p) => (
          <button
            key={p.value}
            aria-label={`${label}: ${p.name}`}
            aria-pressed={value.toLowerCase() === p.value.toLowerCase()}
            onClick={() => onChange(p.value)}
            data-testid={`${testId}-${p.name.toLowerCase()}`}
            className={cn(
              'h-8 w-8 rounded-full border cursor-pointer',
              value.toLowerCase() === p.value.toLowerCase()
                ? 'border-accent ring-2 ring-accent ring-offset-2 ring-offset-surface'
                : 'border-line',
            )}
            style={{ background: p.value }}
          />
        ))}
        <label
          className="relative h-8 w-8 cursor-pointer overflow-hidden rounded-full border border-line"
          style={{
            background:
              'conic-gradient(#f43f5e, #f59e0b, #84cc16, #06b6d4, #8b5cf6, #f43f5e)',
          }}
          title="Custom color"
        >
          <input
            type="color"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="absolute inset-0 cursor-pointer opacity-0"
            aria-label={`Custom ${label}`}
            data-testid={`${testId}-custom`}
          />
        </label>
      </div>
    </div>
  )
}