export interface SliderProps {
  label: string
  value: number
  min: number
  max: number
  step?: number
  display?: string
  onChange: (value: number) => void
  'data-testid'?: string
}

export function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  display,
  onChange,
  ...rest
}: SliderProps) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="flex items-baseline justify-between">
        <span className="text-sm font-medium text-ink">{label}</span>
        <span className="text-sm tabular-nums text-muted">
          {display ?? value}
        </span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-6 w-full accent-(--accent) cursor-pointer"
        {...rest}
      />
    </label>
  )
}