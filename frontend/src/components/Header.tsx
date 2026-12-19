import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/context'
import { loginPath } from '../lib'

export function Header() {
  const { user, token, signOut } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const here = location.pathname + location.search
  const signedIn = Boolean(token)
  const displayName = user?.name || (user ? `User ${user.phone.slice(-4)}` : 'Account')

  return (
    <header className="site-header">
      <div className="site-header__inner">
        <Link to="/" className="brand">
          <span className="brand__mark" aria-hidden="true">
            📍
          </span>
          Local Providers
        </Link>
        <nav className="site-nav" aria-label="Main">
          {user?.providerId ? (
            <NavLink to={`/providers/${user.providerId}`} className="nav-link">
              My listing
            </NavLink>
          ) : (
            <NavLink to="/become-provider" className="nav-link">
              List your service
            </NavLink>
          )}
          {signedIn ? (
            <details className="user-menu">
              <summary className="nav-link user-menu__toggle" aria-label={`Account menu for ${displayName}`}>
                {displayName}
              </summary>
              <div className="user-menu__panel">
                {user && <p className="user-menu__phone">{user.phone}</p>}
                <button
                  type="button"
                  className="btn btn--ghost btn--block"
                  onClick={() => {
                    signOut()
                    navigate('/')
                  }}
                >
                  Sign out
                </button>
              </div>
            </details>
          ) : (
            location.pathname !== '/login' && (
              <Link to={loginPath(here)} className="btn btn--small">
                Sign in
              </Link>
            )
          )}
        </nav>
      </div>
    </header>
  )
}
