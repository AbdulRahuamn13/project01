import { useEffect } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import { Header } from './components/Header'
import { RequireAuth } from './components/RequireAuth'
import { BecomeProviderPage } from './pages/BecomeProviderPage'
import { HomePage } from './pages/HomePage'
import { LoginPage } from './pages/LoginPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { ProviderDetailPage } from './pages/ProviderDetailPage'
import { ProvidersPage } from './pages/ProvidersPage'

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/providers" element={<ProvidersPage />} />
      <Route path="/providers/:id" element={<ProviderDetailPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route
        path="/become-provider"
        element={
          <RequireAuth>
            <BecomeProviderPage />
          </RequireAuth>
        }
      />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  )
}

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo?.(0, 0)
  }, [pathname])
  return null
}

export default function App() {
  return (
    <>
      <ScrollToTop />
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <Header />
      <main id="main" tabIndex={-1}>
        <AppRoutes />
      </main>
      <footer className="site-footer">
        <p>Local Providers · Find and support businesses near you</p>
      </footer>
    </>
  )
}
