import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { TopNav } from '../../components/common/TopNav'

const outlineButton =
  'inline-flex h-button items-center rounded-button border border-line bg-surface px-4 text-body font-bold text-ink'
const primaryButton =
  'inline-flex h-button items-center rounded-button bg-primary px-4 text-body font-bold text-surface'

interface FeatureIconProps {
  children: ReactNode
}

function FeatureIcon({ children }: FeatureIconProps) {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="text-primary"
    >
      {children}
    </svg>
  )
}

const features = [
  {
    title: '스케줄표',
    body: '요일마다 반복되는 근무표를 한 번 짜 두고, 같은 직원의 겹치는 근무를 바로 막아 줘요.',
    icon: (
      <FeatureIcon>
        <rect x="3" y="4" width="18" height="17" rx="2" />
        <path d="M3 9h18M8 2v4M16 2v4M8 13h.01M12 13h.01M16 13h.01M8 17h.01M12 17h.01" />
      </FeatureIcon>
    ),
  },
  {
    title: '재고',
    body: '기준 재고보다 적으면 구매 목록에 올라가고, 이번 달 사용량도 계산해요.',
    icon: (
      <FeatureIcon>
        <rect x="3" y="4" width="18" height="5" rx="1" />
        <path d="M5 9v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9M10 13h4" />
      </FeatureIcon>
    ),
  },
  {
    title: '손익',
    body: '채널별 매출과 고정비를 적으면 달력과 표로 한 달 순수익을 보여 줘요.',
    icon: (
      <FeatureIcon>
        <rect x="2" y="6" width="20" height="12" rx="2" />
        <circle cx="12" cy="12" r="2.5" />
        <path d="M6 12h.01M18 12h.01" />
      </FeatureIcon>
    ),
  },
  {
    title: '일정',
    body: '서류 제출, 거래처 연락처럼 잊기 쉬운 일을 반복 일정으로 챙겨요.',
    icon: (
      <FeatureIcon>
        <rect x="3" y="4" width="18" height="17" rx="2" />
        <path d="M3 9h18M8 2v4M16 2v4" />
        <circle cx="12" cy="15" r="1.5" />
      </FeatureIcon>
    ),
  },
]

const steps = [
  '구글이나 카카오로 로그인하고 매장을 만들어요',
  '직원과 근무표, 재고 품목, 고정비를 한 번 등록해요',
  '매일 매출과 남은 재고만 적으면 순수익과 구매 목록이 나와요',
]

// 랜딩 (AUTH-01). 정적 화면, 로그인 여부와 관계없이 표시
export function LandingPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <TopNav
        right={
          <Link to="/login" className={outlineButton}>
            로그인
          </Link>
        }
      />

      <main className="mx-auto w-full max-w-[1152px] flex-1 px-6 pb-16 pt-10">
        <section className="grid items-center gap-10 md:grid-cols-2">
          <div>
            <h1 className="text-[40px] font-bold leading-[1.2] text-ink">
              단톡방과 수첩에 흩어진 가게 일, 한곳에서 정리해요
            </h1>
            <p className="mt-6 text-body text-ink-secondary">
              알바 근무표, 재고, 매출과 지출, 챙길 일정을 웹 한 곳에서 관리해요. 매일 매출과 남은
              재고만 적으면 순수익과 구매 목록이 나와요.
            </p>
            <div className="mt-6 flex gap-2">
              <Link to="/login" className={primaryButton}>
                시작하기
              </Link>
              <a href="#how" className={outlineButton}>
                어떻게 쓰나요
              </a>
            </div>
          </div>

          <div className="rounded-card border border-line bg-surface p-6">
            <p className="text-caption text-ink-tertiary">홈 화면 미리보기</p>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-card bg-surface-subtle p-4">
                <p className="text-caption text-ink-tertiary">이번 달 순수익</p>
                <p className="mt-1 text-brand font-bold text-ink">6,129,750원</p>
              </div>
              <div className="rounded-card bg-surface-subtle p-4">
                <p className="text-caption text-ink-tertiary">확인 필요</p>
                <p className="mt-1 text-brand font-bold text-warning-ink">2건</p>
              </div>
            </div>
            <ul className="mt-4 text-body">
              <li className="flex items-center justify-between border-b border-line py-3">
                <span className="text-ink-secondary">깍두기</span>
                <span className="text-caption font-bold text-danger">14kg 구매 필요</span>
              </li>
              <li className="flex items-center justify-between py-3">
                <span className="text-ink-secondary">박준호</span>
                <span className="text-caption font-bold text-ink-tertiary">18:00 ~ 22:00</span>
              </li>
            </ul>
          </div>
        </section>

        <section className="mt-12">
          <h2 className="text-title font-bold text-ink">사장님이 매일 챙기는 네 가지</h2>
          <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {features.map((feature) => (
              <div key={feature.title} className="rounded-card border border-line bg-surface p-6">
                {feature.icon}
                <h3 className="mt-3 text-brand font-bold text-ink">{feature.title}</h3>
                <p className="mt-2 text-caption text-ink-tertiary">{feature.body}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="how" className="mt-12 scroll-mt-6">
          <h2 className="text-title font-bold text-ink">이렇게 시작해요</h2>
          <div className="mt-5 grid gap-5 md:grid-cols-3">
            {steps.map((step, index) => (
              <div key={step} className="rounded-card border border-line bg-surface p-6">
                <span className="flex size-8 items-center justify-center rounded-full bg-primary-soft text-caption font-bold text-primary">
                  {index + 1}
                </span>
                <p className="mt-3 text-body text-ink">{step}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mt-10 flex items-center justify-between rounded-card border border-line bg-surface p-8">
          <h2 className="text-brand font-bold text-ink">구글이나 카카오 계정으로 바로 시작해요</h2>
          <Link to="/login" className={primaryButton}>
            시작하기
          </Link>
        </section>
      </main>

      <footer className="border-t border-line py-6 text-center text-caption text-ink-tertiary">
        가게노트 · 개인정보처리방침 · 이용약관
      </footer>
    </div>
  )
}
