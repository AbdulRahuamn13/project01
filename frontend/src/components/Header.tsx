import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/context'
import { loginPath } from '../lib'
import { Avatar } from './Avatar'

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
          <NavLink to="/providers" end className="nav-link nav-link--wide">
            Browse
          </NavLink>
          {user?.providerId ? (
            <NavLink to="/merchant" className="nav-link">
              Merchant panel
            </NavLink>
          ) : (
            <NavLink to="/become-provider" className="nav-link">
              List your service
            </NavLink>
          )}
          {user?.role === 'admin' && (
            <NavLink to="/admin" className="nav-link">
              Admin
            </NavLink>
          )}
          {signedIn ? (
            <details className="user-menu">
              <summary className="nav-link user-menu__toggle" aria-label={`Account menu for ${displayName}`}>
                <Avatar name={displayName} imageUrl={user?.profileImageUrl} size="sm" />
                <span className="user-menu__name">{displayName}</span>
              </summary>
              <div className="user-menu__panel">
                {user && <p className="user-menu__phone">{user.phone}</p>}
                {user?.providerId && (
                  <Link to={`/providers/${user.providerId}`} className="btn btn--ghost btn--block">
                    View my public page
                  </Link>
                )}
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
