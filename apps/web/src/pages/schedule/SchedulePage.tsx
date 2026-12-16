import { NavLink, Outlet } from 'react-router'

// 스케줄표 탭 3개. 첫 탭 대시보드가 /schedule 기본 화면
const TABS = [
  { label: '대시보드', path: '.' },
  { label: '정시 스케줄표', path: 'weekly' },
  { label: '특이사항', path: 'notes' },
]

export function SchedulePage() {
  return (
    <main className="mx-auto max-w-[1200px] px-6 py-8">
      <h1 className="mb-4 text-title font-bold text-ink">스케줄표</h1>
      <nav className="mb-6 flex gap-4 border-b border-line">
        {TABS.map((t) => (
          <NavLink
            key={t.label}
            to={t.path}
            end
            className={({ isActive }) =>
              `px-1 text-body font-bold ${isActive ? 'border-b-2 border-primary pb-2 text-primary' : 'pb-[10px] text-ink-secondary'}`
            }
          >
            {t.label}
          </NavLink>
        ))}
      </nav>
      <Outlet />
    </main>
  )
}
