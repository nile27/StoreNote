import { createBrowserRouter, Navigate } from 'react-router'
import { RequireAuth } from './components/common/RequireAuth'
import { LandingPage } from './pages/auth/LandingPage'
import { LoginPage } from './pages/auth/LoginPage'
import { LogoutPage } from './pages/auth/LogoutPage'
import { StoreLayout } from './components/common/StoreLayout'
import { SchedulePage } from './pages/schedule/SchedulePage'
import { WeeklySchedulePage } from './pages/schedule/WeeklySchedulePage'
import { WorkChangesPage } from './pages/schedule/WorkChangesPage'
import { StoreHomePage } from './pages/stores/StoreHomePage'
import { StoreListPage } from './pages/stores/StoreListPage'

export const router = createBrowserRouter([
  { path: '/', element: <LandingPage /> },
  { path: '/login', element: <LoginPage /> },
  { path: '/logout', element: <LogoutPage /> },
  {
    element: <RequireAuth />,
    children: [
      { path: '/stores', element: <StoreListPage /> },
      {
        path: '/stores/:storeId',
        element: <StoreLayout />,
        // 스케줄표·재고·손익·일정 본문은 각 작업에서 구현
        children: [
          { index: true, element: <StoreHomePage /> },
          {
            path: 'schedule',
            element: <SchedulePage />,
            children: [
              // 대시보드(4-3) 전까지 정시 스케줄표로 이동
              { index: true, element: <Navigate to="weekly" replace /> },
              { path: 'weekly', element: <WeeklySchedulePage /> },
              { path: 'notes', element: <WorkChangesPage /> },
            ],
          },
          { path: 'inventory', element: null },
          { path: 'finance', element: null },
          { path: 'calendar', element: null },
        ],
      },
    ],
  },
])
