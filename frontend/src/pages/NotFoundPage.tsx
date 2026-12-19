import { Link } from 'react-router-dom'

export function NotFoundPage() {
  return (
    <div className="page page--narrow">
      <h1>Page not found</h1>
      <p>We couldn't find that page.</p>
      <Link to="/" className="btn">
        Go to home
      </Link>
    </div>
  )
}
