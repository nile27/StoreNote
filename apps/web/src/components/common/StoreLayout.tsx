import { useEffect } from 'react'
import type { ApiError } from '@gagenote/shared'
import { NavLink, Outlet, useNavigate, useParams } from 'react-router'
import { useStore } from '../../hooks/useStores'
import { TopNav } from './TopNav'

// CMP-01 상단 메뉴가 있는 매장 안 레이아웃
const MENUS = [
  { label: '홈', path: '', end: true },
  { label: '스케줄표', path: '/schedule', end: false },
  { label: '재고', path: '/inventory', end: false },
  { label: '손익', path: '/finance', end: false },
  { label: '일정', path: '/calendar', end: false },
]

export function StoreLayout() {
  const { storeId = '' } = useParams()
  const navigate = useNavigate()
  const { data: store, error } = useStore(storeId)

  // 없는 매장·남의 매장이면 목록으로
  useEffect(() => {
    if (error && (error as unknown as ApiError).code === 'NOT_FOUND') navigate('/stores', { replace: true })
  }, [error, navigate])

  const base = `/stores/${storeId}`

  return (
    <>
      <TopNav logoTo={base}>
        <button
          type="button"
          aria-label="매장 바꾸기"
          className="flex h-button items-center gap-2 rounded-button border border-line bg-surface-subtle px-4 text-body font-bold text-ink"
          onClick={() => navigate('/stores')}
        >
          {store?.name}
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-ink-tertiary" aria-hidden="true">
            <path d="M4 6l4 4 4-4" />
          </svg>
        </button>
        <nav className="flex gap-1">
          {MENUS.map((m) => (
            <NavLink
              key={m.label}
              to={base + m.path}
              end={m.end}
              className={({ isActive }) =>
                `rounded-button px-3 py-2 text-body font-bold ${isActive ? 'bg-primary-soft text-primary' : 'text-ink-secondary'}`
              }
            >
              {m.label}
            </NavLink>
          ))}
        </nav>
      </TopNav>
      <Outlet />
    </>
  )
}
