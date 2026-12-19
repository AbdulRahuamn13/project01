import { useId, useState } from 'react'
import { KIND_LABELS, KIND_ORDER, type Category } from '../api'

interface CategoryPickerProps {
  categories: Category[]
  value: number | null
  onChange: (id: number) => void
}

/** Every category as a radio button, grouped by kind, with a search box on top. */
export function CategoryPicker({ categories, value, onChange }: CategoryPickerProps) {
  const id = useId()
  const [filter, setFilter] = useState('')
  const term = filter.trim().toLowerCase()
  const visible = term ? categories.filter((c) => c.name.toLowerCase().includes(term) || c.slug.includes(term)) : categories

  return (
    <div className="category-picker">
      <div className="field">
        <label htmlFor={`${id}-search`}>Search categories</label>
        <input
          id={`${id}-search`}
          type="search"
          placeholder="e.g. plumber, bakery, pottery"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
      </div>
      {visible.length === 0 && <p className="muted">No category matches “{filter}”. Try another word.</p>}
      {KIND_ORDER.map((kind) => {
        const group = visible.filter((c) => c.kind === kind)
        if (!group.length) return null
        return (
          <fieldset key={kind} className="choice-group">
            <legend>{KIND_LABELS[kind]}</legend>
            <div className="choice-grid">
              {group.map((c) => (
                <label key={c.id} className={`choice${value === c.id ? ' is-selected' : ''}`}>
                  <input type="radio" name={`${id}-category`} value={c.id} checked={value === c.id} onChange={() => onChange(c.id)} />
                  <span>{c.name}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )
      })}
    </div>
  )
}
