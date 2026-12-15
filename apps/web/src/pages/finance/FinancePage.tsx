import { Navigate, NavLink, Outlet, useLocation, useParams } from 'react-router'
import { seoulToday } from '../../lib/date'

// 손익 탭 2개. "월별 손익" 은 6-3 전까지 오늘 일별 입력으로 이동
export function FinancePage() {
  const { storeId = '' } = useParams()
  const { pathname } = useLocation()
  const base = `/stores/${storeId}/finance`
  const onFixed = pathname.endsWith('/fixed')
  const tab = (active: boolean) => `px-1 pb-2 text-body font-bold ${active ? 'text-primary' : 'text-ink-secondary'}`

  return (
    <main className="mx-auto max-w-[1200px] px-6 py-8">
      <h1 className="mb-4 text-title font-bold text-ink">손익</h1>
      <nav className="mb-6 flex gap-4 border-b border-line">
        <NavLink to={base} end className={() => tab(!onFixed)}>
          월별 손익
        </NavLink>
        <NavLink to={`${base}/fixed`} className={({ isActive }) => tab(isActive)}>
          고정비
        </NavLink>
      </nav>
      <Outlet />
    </main>
  )
}

// /finance → 오늘(서울) 일별 입력
export function FinanceToday() {
  const { storeId = '' } = useParams()
  return <Navigate to={`/stores/${storeId}/finance/${seoulToday()}`} replace />
}
