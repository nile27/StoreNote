import type { ApiError } from '@gagenote/shared'
import { Navigate, Outlet } from 'react-router'
import { useMe } from '../../hooks/useMe'

// 로그인 필요 화면 보호. /api/me 401 이면 /login 으로 이동
export function RequireAuth() {
  const { isPending, error } = useMe()

  if (isPending) return null
  if (error) {
    if ((error as unknown as ApiError).code === 'UNAUTHORIZED') return <Navigate to="/login" replace />
    return <p className="p-8 text-body text-danger-strong">잠시 후 다시 시도해 주세요.</p>
  }
  return <Outlet />
}
