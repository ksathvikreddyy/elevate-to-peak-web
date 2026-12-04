import { lazy, Suspense, type ComponentType, type ReactNode } from 'react'
import { Navigate, Route, Routes } from 'react-router'

import { PageLoading } from '@/components/app/page-state'
import { LoginForm } from '@/components/login-form'
import { SignUpForm } from '@/components/sign-up-form'
import { AppLayout } from '@/layouts/app-layout'
import { AuthLayout } from '@/layouts/auth-layout'

/** Load a page's code only when it is first opened. */
const page = (load: () => Promise<Record<string, ComponentType>>, name: string) => {
  const Page = lazy(() => load().then((m) => ({ default: m[name] })))
  return (
    <Suspense fallback={<PageLoading />}>
      <Page />
    </Suspense>
  )
}

/** Route -> page. Every url in src/nav.ts needs an entry here. */
const pages: Record<string, ReactNode> = {
  '/dashboard': page(() => import('@/pages/dashboard-page'), 'DashboardPage'),
  '/projects': page(() => import('@/pages/projects-page'), 'ProjectsPage'),
  '/pipeline': page(() => import('@/pages/pipeline-page'), 'PipelinePage'),
  '/projections': page(() => import('@/pages/projections-page'), 'ProjectionsPage'),
  '/actuals': page(() => import('@/pages/actuals-page'), 'ActualsPage'),
  '/work-at-risk': page(() => import('@/pages/work-at-risk-page'), 'WorkAtRiskPage'),
  '/expenses': page(() => import('@/pages/expenses-page'), 'ExpensesPage'),
  '/admin/customers': page(() => import('@/pages/customers-page'), 'CustomersPage'),
  '/admin/people': page(() => import('@/pages/people-page'), 'PeoplePage'),
  '/admin/calendar': page(() => import('@/pages/calendar-page'), 'CalendarPage'),
  '/admin/targets': page(() => import('@/pages/targets-page'), 'TargetsPage'),
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<AuthLayout><LoginForm /></AuthLayout>} />
      <Route path="/sign-up" element={<AuthLayout><SignUpForm /></AuthLayout>} />
      <Route element={<AppLayout />}>
        {Object.entries(pages).map(([path, element]) => (
          <Route key={path} path={path} element={element} />
        ))}
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Route>
    </Routes>
  )
}