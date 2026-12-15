import { useEffect, useState } from 'react'
import { useParams } from 'react-router'
import type { ItemFilter } from '@gagenote/shared'
import { useItems } from '../../hooks/useItems'
import { PurchaseCard } from './PurchaseCard'
import { ItemEditRow, StatusBadge } from './ItemEditRow'

const ERROR_MESSAGE = '잠시 후 다시 시도해 주세요.'
const head = 'px-3 py-3 text-left text-caption font-bold text-ink-tertiary'
const cell = 'px-3 py-5 align-middle text-body text-ink'
const PAGE_SIZE = 10
const SEARCH_DELAY_MS = 300
// 서버가 마지막 페이지로 맞춰 주는 값 (새 품목은 맨 뒤라 마지막 페이지에서 보임). 서버 page 검사(9자리 이하)와 맞춘 값
const LAST_PAGE = 999_999_999
const chip = 'h-9 rounded-full border px-4 text-caption font-bold disabled:opacity-40'
const pageButton = 'h-9 w-9 rounded-button text-caption font-bold disabled:opacity-40'

// INV-01 재고, INV-03 빈 상태, INV-04 새 줄. 상태·사용량은 서버 값만 표시
export function InventoryPage() {
  const { storeId = '' } = useParams()
  const [filter, setFilter] = useState<ItemFilter>('all')
  // 입력값과 0.3초 뒤 반영값
  const [qInput, setQInput] = useState('')
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const listQuery = { filter, q, page }
  const query = useItems(storeId, listQuery)
  // 수정은 품목 id, 추가는 'new'. 한 번에 한 줄
  const [editing, setEditing] = useState<string | 'new' | null>(null)
  const data = query.data
  const items = data?.items

  // 검색어는 입력 0.3초 뒤 반영, 1페이지로
  useEffect(() => {
    const t = setTimeout(() => {
      // 열린 줄이 있으면 반영 보류 (닫히면 effect 가 다시 실행)
      if (editing !== null) return
      const next = qInput.trim()
      if (next === q) return
      setQ(next)
      setPage(1)
    }, SEARCH_DELAY_MS)
    return () => clearTimeout(t)
  }, [qInput, q, editing])

  if (query.isError && !items) {
    return (
      <main className="mx-auto max-w-[1200px] px-6 py-8">
        <p className="text-body text-danger-strong">{ERROR_MESSAGE}</p>
      </main>
    )
  }
  if (!data || !items) return null

  const close = () => setEditing(null)
  const changeFilter = (next: ItemFilter) => {
    setFilter(next)
    setPage(1)
  }
  // 추가 성공: 전체 필터, 검색어 비움, 마지막 페이지
  const onCreated = () => {
    setFilter('all')
    setQInput('')
    setQ('')
    setPage(LAST_PAGE)
    close()
  }
  const { counts } = data
  const pageCount = Math.max(1, Math.ceil(data.total / PAGE_SIZE))
  // 한 페이지를 넘거나 검색·필터가 걸려 있을 때만 표시
  const showControls = counts.all > PAGE_SIZE || q !== '' || filter === 'need'
  // 수정 중 품목이 목록에서 사라지면(다른 곳 삭제) 수정 상태 해제
  const active = editing === 'new' || items.some((i) => i.id === editing) ? editing : null

  return (
    <main className="mx-auto max-w-[1200px] px-6 py-8">
      <h1 className="mb-6 text-title font-bold text-ink">재고</h1>
      <PurchaseCard storeId={storeId} />
      {counts.all === 0 && active === null ? (
        <section className="mx-auto mt-16 max-w-[520px] rounded-card border border-line bg-surface px-6 py-8 text-center">
          <svg
            className="mx-auto mb-3 text-ink-secondary"
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <rect x="3" y="3" width="18" height="5" rx="1" />
            <path d="M5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8M10 12h4" />
          </svg>
          <p className="mb-2 text-body font-bold text-ink">등록된 재고 품목이 없어요</p>
          <p className="mb-6 text-body text-ink-secondary">자주 발주하는 품목의 이름, 단위, 기준 재고를 등록해 두세요.</p>
          <button
            type="button"
            className="h-button rounded-button bg-primary px-6 text-body font-bold text-surface"
            onClick={() => setEditing('new')}
          >
            첫 품목 추가하기
          </button>
        </section>
      ) : (
        <section className="rounded-card border border-line bg-surface p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-body font-bold text-ink">
              <span>품목별 남은 수량</span> <span className="ml-1 font-normal text-ink-tertiary">{`전체 ${counts.all}개`}</span>
            </h2>
            <button
              type="button"
              className="text-body font-bold text-primary disabled:opacity-40"
              disabled={active !== null}
              onClick={() => setEditing('new')}
            >
              품목 추가
            </button>
          </div>
          {showControls && (
            <div className="mb-4 flex items-center justify-between">
              <div className="flex gap-2">
                {(
                  [
                    ['all', `전체 ${counts.all}`],
                    ['need', `구매 필요 ${counts.need}`],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={filter === value}
                    className={`${chip} ${filter === value ? 'border-primary bg-primary-soft text-primary' : 'border-line-strong bg-surface text-ink-secondary'}`}
                    disabled={active !== null}
                    onClick={() => changeFilter(value)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="relative">
                <svg
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted"
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <circle cx="11" cy="11" r="7" />
                  <path d="M20 20l-4-4" />
                </svg>
                <input
                  aria-label="품목 이름으로 찾기"
                  placeholder="품목 이름으로 찾기"
                  className="h-10 w-[280px] rounded-button border border-line-strong bg-surface pl-10 pr-3 text-caption text-ink disabled:opacity-40"
                  value={qInput}
                  disabled={active !== null}
                  onChange={(e) => setQInput(e.target.value)}
                />
              </div>
            </div>
          )}
          <table className="w-full table-fixed border-collapse">
            <colgroup>
              <col className="w-[20%]" />
              <col className="w-[10%]" />
              <col className="w-[20%]" />
              <col className="w-[16%]" />
              <col className="w-[14%]" />
              <col className="w-[20%]" />
            </colgroup>
            <thead>
              <tr className="border-b border-line">
                <th className={head}>품목 (단위)</th>
                <th className={head}>기준 재고</th>
                <th className={head}>남은 수량</th>
                <th className={head}>상태</th>
                <th className={head}>이번 달 사용량</th>
                <th className={`${head} text-right`}>관리</th>
              </tr>
            </thead>
            <tbody>
              {items.length === 0 && active !== 'new' && (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-body text-ink-tertiary">
                    조건에 맞는 품목이 없어요.
                  </td>
                </tr>
              )}
              {items.map((item) =>
                active === item.id ? (
                  <ItemEditRow
                    key={item.id}
                    storeId={storeId}
                    item={item}
                    listQuery={listQuery}
                    onClose={close}
                  />
                ) : (
                  <tr key={item.id} className="border-b border-line">
                    <td className={cell}>
                      <span className="font-bold">{item.name}</span>
                      {item.unit && <span className="ml-1 text-caption text-ink-tertiary">{`(${item.unit})`}</span>}
                    </td>
                    <td className={cell}>{item.baseQty}</td>
                    <td className={cell}>
                      <span className="font-bold">{item.currentQty}</span>
                    </td>
                    <td className={cell}>
                      <StatusBadge item={item} />
                    </td>
                    <td className={cell}>{`${item.monthUsage}${item.unit}`}</td>
                    <td className={`${cell} text-right`}>
                      <button
                        type="button"
                        className="text-body font-bold text-primary disabled:opacity-40"
                        disabled={active !== null}
                        onClick={() => setEditing(item.id)}
                      >
                        수정
                      </button>
                    </td>
                  </tr>
                ),
              )}
              {active === 'new' && (
                <ItemEditRow storeId={storeId} listQuery={listQuery} onClose={close} onCreated={onCreated} />
              )}
            </tbody>
          </table>
          {showControls && pageCount > 1 && (
            <nav aria-label="페이지" className="mt-6 flex justify-center gap-1">
              {Array.from({ length: pageCount }, (_, i) => i + 1).map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-current={n === data.page ? 'page' : undefined}
                  className={`${pageButton} ${n === data.page ? 'bg-primary text-surface' : 'text-ink-secondary'}`}
                  disabled={active !== null}
                  onClick={() => setPage(n)}
                >
                  {n}
                </button>
              ))}
            </nav>
          )}
        </section>
      )}
    </main>
  )
}
