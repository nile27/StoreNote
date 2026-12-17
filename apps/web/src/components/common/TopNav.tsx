import type { ReactNode } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router'
import { logout } from '../../api/auth.api'
import { StoreIcon } from './StoreIcon'

interface TopNavProps {
  logoTo?: string
  children?: ReactNode
  right?: ReactNode
}

// 상단 줄: 로고 + (매장 안이면 children) + 오른쪽 (right 없으면 로그아웃)
export function TopNav({
  logoTo,
  children,
  right,
}: TopNavProps) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const logoutMutation = useMutation({
    mutationFn: logout,
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: ['me'] })
      navigate('/logout')
    },
  })

  const logo = (
    <>
      <StoreIcon size={22} />
      <strong className="text-brand font-bold text-ink">가게노트</strong>
    </>
  )

  return (
    <header className="flex h-topnav items-center gap-6 border-b border-line bg-surface px-16">
      {logoTo ? (
        <Link to={logoTo} className="flex items-center gap-2">
          {logo}
        </Link>
      ) : (
        <div className="flex items-center gap-2">{logo}</div>
      )}
      <div className="flex flex-1 items-center gap-4">{children}</div>
      {right ?? (
        <button
          type="button"
          className="h-button rounded-button px-4 text-body font-bold text-ink-tertiary disabled:opacity-50"
          disabled={logoutMutation.isPending}
          onClick={() => logoutMutation.mutate()}
        >
          로그아웃
        </button>
      )}
    </header>
  )
}
