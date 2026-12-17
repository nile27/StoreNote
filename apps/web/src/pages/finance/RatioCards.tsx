import type { FinanceOverview, MonthOverview } from '@gagenote/shared'

const card = 'rounded-card border border-line bg-surface p-6'
const COLORS = ['#1b64da', '#5ba3f5', '#c7defc', '#9bb8e0']
const PART_COLORS = ['#4e5968', '#8b95a1', '#d1d6db', '#1b64da']

// 비율 표시 "61.4%", 없으면 "—"
const pct = (r: number | null) => (r === null ? '—' : `${r.toFixed(1)}%`)
const num = (n: number) => n.toLocaleString('en-US')

type Slice = { key: string; label: string; ratio: number | null; amount: number; color: string }

interface BarProps {
  slices: Slice[]
}

interface RowsProps {
  slices: Slice[]
}

interface RatioCardsProps {
  overview: FinanceOverview
}

// 막대: 음수 부분은 0 으로 두고 양수끼리 너비 나눔 (표시용)
function Bar({ slices }: BarProps) {
  const positive = slices.map((s) => Math.max(0, s.amount))
  const total = positive.reduce((a, b) => a + b, 0)
  return (
    <div className="mb-4 flex h-3 overflow-hidden rounded-full bg-surface-subtle" aria-hidden="true">
      {total > 0 &&
        slices.map((s, i) => (
          <div key={s.key} style={{ width: `${(positive[i] / total) * 100}%`, backgroundColor: s.color }} />
        ))}
    </div>
  )
}

function Rows({ slices }: RowsProps) {
  return (
    <div>
      {slices.map((s) => (
        <div key={s.key} className="flex items-center gap-3 border-b border-line py-2 last:border-b-0">
          <span className="min-w-0 flex-1 truncate text-body text-ink">
            <span style={{ color: s.color }} aria-hidden="true">
              ●
            </span>{' '}
            {s.label}
          </span>
          <span className="w-16 text-right text-body font-bold text-ink">{pct(s.ratio)}</span>
          <span className="w-28 text-right text-caption text-ink-tertiary">
            {num(s.amount)}
            <span className="sr-only">원</span>
          </span>
        </div>
      ))}
    </div>
  )
}

const compare = (label: string, items: [string, number | null][]) =>
  `${label} 한 달: ${items.map(([n, r]) => `${n} ${pct(r)}`).join(' · ')}`

// FIN-01 매출 구성, 매출 100원은 어디로. 비율·금액은 서버 값
export function RatioCards({ overview }: RatioCardsProps) {
  const { thisMonth: t, lastMonth: l, lastMonthLabel } = overview
  const channelSlices: Slice[] = t.channels.map((c, i) => ({
    key: c.name,
    label: c.name,
    ratio: c.ratio,
    amount: c.amount,
    color: COLORS[i % COLORS.length],
  }))
  const fixedName = t.fixedCostNames.length > 0 ? `고정비 (${t.fixedCostNames.join(' · ')})` : '고정비'
  const partSlices: Slice[] = [
    { key: 'fixedCost', label: fixedName, ratio: t.partRatios.fixedCost, amount: t.parts.fixedCost, color: PART_COLORS[0] },
    { key: 'labor', label: '인건비', ratio: t.partRatios.labor, amount: t.parts.labor, color: PART_COLORS[1] },
    { key: 'other', label: '기타 지출', ratio: t.partRatios.other, amount: t.parts.other, color: PART_COLORS[2] },
    { key: 'net', label: '순수익', ratio: t.partRatios.net, amount: t.parts.net, color: PART_COLORS[3] },
  ]
  const lastChannels = l.channels.map((c) => [c.name, c.ratio] as [string, number | null])
  const lastParts = (o: MonthOverview): [string, number | null][] => [
    ['고정비', o.partRatios.fixedCost],
    ['인건비', o.partRatios.labor],
    ['순수익', o.partRatios.net],
  ]
  const hasLast = l.salesTotal !== 0

  return (
    <div className="mt-6 grid grid-cols-2 gap-6">
      <section className={card}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-[18px] font-bold text-ink">매출 구성</h2>
          <span className="text-caption text-ink-tertiary">이번 달 채널별 비중</span>
        </div>
        <Bar slices={channelSlices} />
        <Rows slices={channelSlices} />
        {hasLast && <p className="mt-4 text-caption text-ink-tertiary">{compare(lastMonthLabel, lastChannels)}</p>}
      </section>
      <section className={card}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-[18px] font-bold text-ink">매출 100원은 어디로</h2>
          <span className="text-caption text-ink-tertiary">이번 달 매출 대비 비율</span>
        </div>
        <Bar slices={partSlices} />
        <Rows slices={partSlices} />
        {hasLast && <p className="mt-4 text-caption text-ink-tertiary">{compare(lastMonthLabel, lastParts(l))}</p>}
      </section>
    </div>
  )
}
