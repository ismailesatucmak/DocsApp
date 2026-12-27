import './part-bar.css'

interface PartBarProps {
  /** What the part shows, e.g. "Satır 1–100.000 / 420.000". */
  label: string
  part: number
  count: number
  onChange: (part: number) => void
}

/** Steps through content that is too long for one page: a browser page ends at about 33 million pixels. */
export function PartBar({ label, part, count, onChange }: PartBarProps) {
  if (count < 2) return null
  return (
    <nav className="part-bar" aria-label="Bölümler">
      <button type="button" disabled={part === 0} onClick={() => onChange(part - 1)} aria-label="Önceki bölüm">
        ‹
      </button>
      <span aria-live="polite">{label}</span>
      <button type="button" disabled={part === count - 1} onClick={() => onChange(part + 1)} aria-label="Sonraki bölüm">
        ›
      </button>
    </nav>
  )
}
