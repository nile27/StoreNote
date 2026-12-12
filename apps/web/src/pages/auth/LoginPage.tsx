import { useSearchParams } from 'react-router'
import { AuthFrame } from '../../components/common/AuthFrame'

// AUTH-02 로그인, ?error=1 이면 AUTH-04 오류 알림
export function LoginPage() {
  const [params] = useSearchParams()
  const failed = params.get('error') === '1'

  return (
    <AuthFrame>
      <h1 className="text-title font-bold text-ink">로그인</h1>
      <p className="text-body text-ink-secondary">비밀번호 없이, 쓰던 계정으로 들어와요.</p>
      {failed && (
        <div role="alert" className="mt-4 rounded-card bg-danger-soft p-4">
          <p className="text-body font-bold text-danger-strong">로그인하지 못했어요</p>
          <p className="text-caption text-danger-strong">
            로그인을 취소했거나 연결이 끊겼어요. 아래 버튼으로 다시 시도해 주세요.
          </p>
        </div>
      )}
      <a
        href="/api/auth/google"
        className="mt-4 flex h-button-lg items-center justify-center rounded-button border border-line-strong bg-surface text-body font-bold text-ink"
      >
        Google로 계속하기
      </a>
      <p className="mt-4 border-t border-line pt-4 text-caption text-ink-tertiary">
        계속하면 이용약관과 개인정보처리방침에 동의하게 돼요.
      </p>
    </AuthFrame>
  )
}
