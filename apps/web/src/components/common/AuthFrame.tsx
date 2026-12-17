import type { ReactNode } from 'react'

interface AuthFrameProps {
  children: ReactNode
}

// 로그인·로그아웃 화면 공통 틀: 상단 로고 줄 + 가운데 카드(440px)
export function AuthFrame({ children }: AuthFrameProps) {
  return (
    <div className="min-h-screen bg-page">
      <header className="flex h-topnav items-center border-b border-line bg-surface px-16">
        <strong className="text-brand font-bold text-ink">가게노트</strong>
      </header>
      <main className="mx-auto mt-18 w-110 rounded-card border border-line bg-surface p-8">{children}</main>
    </div>
  )
}
