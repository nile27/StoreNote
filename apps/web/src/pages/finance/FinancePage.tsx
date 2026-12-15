import { Navigate, NavLink, Outlet, useLocation, useParams } from 'react-router'
import { seoulToday } from '../../lib/date'

// 손익 탭 2개. "월별 손익" 은 6-3 전까지 오늘 일별 입력으로 이동
export function FinancePage() {
  const { storeId = '' } = useParams()
  const { pathname } = useLocation()
  const base = `/stores/${storeId}/finance`
  const onFixed = pathname.endsWith('/fixed')
  // 활성 탭은 파란 밑줄 (비활성은 같은 높이만 맞춤)
  const tab = (active: boolean) =>
    `px-1 text-body font-bold ${active ? 'border-b-2 border-primary pb-2 text-primary' : 'pb-[10px] text-ink-secondary'}`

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
