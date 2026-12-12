import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import { logout } from '../../api/auth.api'

// CMP-01 상단 메뉴. 디자인 캔버스 "00 공통 컴포넌트" TopNav 보드 기준 (뼈대 단계: 메뉴만)
const MENUS = ['홈', '스케줄표', '재고', '손익', '일정']

export function TopNav() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const logoutMutation = useMutation({
    mutationFn: logout,
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: ['me'] })
      navigate('/logout')
    },
  })

  return (
    <header className="flex h-topnav items-center gap-6 border-b border-line bg-surface px-16">
      <strong className="text-brand font-bold text-ink">가게노트</strong>
      <nav className="flex flex-1 gap-4 text-body text-ink-secondary">
        {MENUS.map((menu) => (
          <span key={menu}>{menu}</span>
        ))}
      </nav>
      <button
        type="button"
        className="h-button rounded-button border border-line-strong bg-surface px-4 text-body text-ink disabled:opacity-50"
        disabled={logoutMutation.isPending}
        onClick={() => logoutMutation.mutate()}
      >
        로그아웃
      </button>
    </header>
  )
}
