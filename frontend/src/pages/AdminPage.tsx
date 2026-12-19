import { useCallback, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api, type AdminStats } from '../api'
import { useAuth } from '../auth/context'
import { Loading } from '../components/Status'
import { tabPanelProps } from '../components/tabPanel'
import { Tabs, type TabDef } from '../components/Tabs'
import { AdminCategories } from './admin/AdminCategories'
import { AdminOverview } from './admin/AdminOverview'
import { AdminProviders } from './admin/AdminProviders'
import { AdminReports } from './admin/AdminReports'
import { AdminUsers } from './admin/AdminUsers'
import { AdminVerifications } from './admin/AdminVerifications'

type Tab = 'overview' | 'verification' | 'reports' | 'providers' | 'users' | 'categories'
const TAB_IDS: Tab[] = ['overview', 'verification', 'reports', 'providers', 'users', 'categories']

export function AdminPage() {
  const { user, checking } = useAuth()
  const [params, setParams] = useSearchParams()
  const tabParam = params.get('tab') as Tab | null
  const tab: Tab = tabParam && TAB_IDS.includes(tabParam) ? tabParam : 'overview'
  const [stats, setStats] = useState<AdminStats | null>(null)
  const isAdmin = user?.role === 'admin'

  const refreshStats = useCallback(() => {
    api.admin
      .getStats()
      .then(setStats)
      .catch(() => {
        /* Only used for tab badges. */
      })
  }, [])

  useEffect(() => {
    if (isAdmin) refreshStats()
  }, [isAdmin, refreshStats])

  if (!isAdmin) {
    if (checking) return <Loading label="Checking your account…" />
    return (
      <div className="page page--narrow">
        <div className="card">
          <h1>Admins only</h1>
          <p>This page is for the Local Providers team. If you think you should have access, ask an admin.</p>
          <Link to="/" className="btn">
            Go to the home page
          </Link>
        </div>
      </div>
    )
  }

  const tabs: TabDef<Tab>[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'verification', label: 'Verification', badge: stats?.pendingVerifications },
    { id: 'reports', label: 'Reports', badge: stats?.openReports },
    { id: 'providers', label: 'Providers' },
    { id: 'users', label: 'Users' },
    { id: 'categories', label: 'Categories' },
  ]

  function selectTab(next: Tab) {
    const p = new URLSearchParams()
    if (next !== 'overview') p.set('tab', next)
    setParams(p, { replace: true })
  }

  return (
    <div className="page admin">
      <p className="eyebrow">Admin panel</p>
      <h1>Manage Local Providers</h1>
      <Tabs tabs={tabs} active={tab} onChange={selectTab} label="Admin sections" idPrefix="admin" />
      <div {...tabPanelProps('admin', tab)}>
        {tab === 'overview' && <AdminOverview onStats={setStats} />}
        {tab === 'verification' && <AdminVerifications onChange={refreshStats} />}
        {tab === 'reports' && <AdminReports onChange={refreshStats} />}
        {tab === 'providers' && <AdminProviders onChange={refreshStats} />}
        {tab === 'users' && <AdminUsers />}
        {tab === 'categories' && <AdminCategories />}
      </div>
    </div>
  )
}
