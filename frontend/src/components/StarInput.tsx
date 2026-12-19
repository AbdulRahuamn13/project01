interface StarInputProps {
  value: number
  onChange: (value: number) => void
  name?: string
  legend?: string
}

const WORDS = ['', 'Poor', 'Fair', 'Good', 'Very good', 'Excellent']

/** Accessible 1–5 star picker built from native radio buttons. */
export function StarInput({ value, onChange, name = 'rating', legend = 'Your rating' }: StarInputProps) {
  return (
    <fieldset className="star-input">
      <legend>{legend}</legend>
      <div className="star-input__options">
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className={`star-input__star${n <= value ? ' is-on' : ''}`}>
            <input
              type="radio"
              name={name}
              value={n}
              checked={value === n}
              onChange={() => onChange(n)}
              className="visually-hidden"
            />
            <span aria-hidden="true">★</span>
            <span className="visually-hidden">
              {n} {n === 1 ? 'star' : 'stars'} – {WORDS[n]}
            </span>
          </label>
        ))}
        <span className="star-input__word" aria-hidden="true">
          {WORDS[value] ?? ''}
        </span>
      </div>
    </fieldset>
  )
}
