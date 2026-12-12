import { Link } from 'react-router'
import { AuthFrame } from '../../components/common/AuthFrame'

// AUTH-03 로그아웃 완료
export function LogoutPage() {
  return (
    <AuthFrame>
      <h1 className="text-center text-title font-bold text-ink">로그아웃했어요</h1>
      <p className="text-center text-body text-ink-secondary">저장한 기록은 그대로 남아 있어요.</p>
      <Link
        to="/login"
        className="mt-4 flex h-button items-center justify-center rounded-button bg-primary text-body font-bold text-surface"
      >
        다시 로그인
      </Link>
      <Link
        to="/"
        className="mt-4 flex h-button items-center justify-center rounded-button border border-line bg-surface text-body font-bold text-ink"
      >
        첫 화면으로
      </Link>
    </AuthFrame>
  )
}
