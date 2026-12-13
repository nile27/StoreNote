import { createBrowserRouter, Navigate } from 'react-router'
import { RequireAuth } from './components/common/RequireAuth'
import { LoginPage } from './pages/auth/LoginPage'
import { LogoutPage } from './pages/auth/LogoutPage'
import { StoreLayout } from './components/common/StoreLayout'
import { StoreHomePage } from './pages/stores/StoreHomePage'
import { StoreListPage } from './pages/stores/StoreListPage'

export const router = createBrowserRouter([
  // 랜딩(2-4) 전까지 / 는 /login 으로 이동
  { path: '/', element: <Navigate to="/login" replace /> },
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
          { path: 'schedule', element: null },
          { path: 'inventory', element: null },
          { path: 'finance', element: null },
          { path: 'calendar', element: null },
        ],
      },
    ],
  },
])
