import { createBrowserRouter } from 'react-router'
import { RequireAuth } from './components/common/RequireAuth'
import { LandingPage } from './pages/auth/LandingPage'
import { LoginPage } from './pages/auth/LoginPage'
import { LogoutPage } from './pages/auth/LogoutPage'
import { StoreLayout } from './components/common/StoreLayout'
import { CalendarPage } from './pages/calendar/CalendarPage'
import { FinanceDayPage } from './pages/finance/FinanceDayPage'
import { MonthlyFinancePage } from './pages/finance/MonthlyFinancePage'
import { FixedCostPage } from './pages/finance/FixedCostPage'
import { FinancePage } from './pages/finance/FinancePage'
import { InventoryPage } from './pages/inventory/InventoryPage'
import { DashboardPage } from './pages/schedule/DashboardPage'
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
              { index: true, element: <DashboardPage /> },
              { path: 'weekly', element: <WeeklySchedulePage /> },
              { path: 'notes', element: <WorkChangesPage /> },
            ],
          },
          { path: 'inventory', element: <InventoryPage /> },
          {
            path: 'finance',
            element: <FinancePage />,
            children: [
              { index: true, element: <MonthlyFinancePage /> },
              { path: 'fixed', element: <FixedCostPage /> },
              { path: ':date', element: <FinanceDayPage /> },
            ],
          },
          { path: 'calendar', element: <CalendarPage /> },
        ],
      },
    ],
  },
])
