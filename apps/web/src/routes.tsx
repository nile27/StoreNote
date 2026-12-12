import { createBrowserRouter, Navigate } from 'react-router'
import { RequireAuth } from './components/common/RequireAuth'
import { LoginPage } from './pages/auth/LoginPage'
import { LogoutPage } from './pages/auth/LogoutPage'
import { StoreListPage } from './pages/stores/StoreListPage'

export const router = createBrowserRouter([
  // 랜딩(2-4) 전까지 / 는 /login 으로 이동
  { path: '/', element: <Navigate to="/login" replace /> },
  { path: '/login', element: <LoginPage /> },
  { path: '/logout', element: <LogoutPage /> },
  {
    element: <RequireAuth />,
    children: [{ path: '/stores', element: <StoreListPage /> }],
  },
])
