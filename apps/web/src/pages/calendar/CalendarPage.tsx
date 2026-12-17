import { useState } from 'react'
import { useParams } from 'react-router'
import { ConfirmDeleteModal } from '../../components/common/ConfirmDeleteModal'
import { useDeleteSchedule, useSchedules } from '../../hooks/useSchedules'
import { eulReul } from '../inventory/josa'
import { ScheduleFormModal } from './ScheduleFormModal'
import { ScheduleRow } from './ScheduleRow'

const ERROR_MESSAGE = '잠시 후 다시 시도해 주세요.'
const REPEAT_WORD = { WEEKLY: '매주', MONTHLY: '매월', YEARLY: '매년' } as const

interface CountCardProps {
  label: string
  count: number
}

function CountCard({ label, count }: CountCardProps) {
  return (
    <div className="flex-1 rounded-card border border-line bg-surface p-6">
      <p className="text-caption text-ink-tertiary">{label}</p>
      <p className="mt-1 text-[24px] font-bold text-ink">{`${count}개`}</p>
    </div>
  )
}

// CAL-01 일정, CAL-02 빈 상태. 회차·묶음·개수는 서버 값만 표시
export function CalendarPage() {
  const { storeId = '' } = useParams()
  const query = useSchedules(storeId)
  // 추가 'new', 수정 일정 id
  const [editing, setEditing] = useState<string | 'new' | null>(null)
  const [confirming, setConfirming] = useState(false)
  const data = query.data
  const target = data ? [...data.today, ...data.thisWeek, ...data.later].find((i) => i.id === editing) : undefined
  const remove = useDeleteSchedule(storeId, target?.id ?? '')
  const [deleteError, setDeleteError] = useState<string | null>(null)

  if (!data) {
    return (
      <main className="mx-auto max-w-[1200px] px-6 py-8">
        {query.isError && <p className="text-body text-danger-strong">{ERROR_MESSAGE}</p>}
      </main>
    )
  }

  const close = () => {
    setEditing(null)
    setConfirming(false)
    setDeleteError(null)
  }

  const groups = [
    { label: '오늘', items: data.today },
    { label: '이번 주', items: data.thisWeek },
    { label: '이후', items: data.later },
  ].filter((g) => g.items.length > 0)

  const modal = (editing === 'new' || target) && (
    <ScheduleFormModal
      key={editing}
      storeId={storeId}
      item={target}
      onDelete={() => setConfirming(true)}
      onClose={close}
    />
  )
  const confirm = confirming && target && (
    <ConfirmDeleteModal
      title={`${target.title}${eulReul(target.title)} 삭제할까요?`}
      message={
        target.repeat === 'ONCE'
          ? '일정 목록에서 사라져요.'
          : `${REPEAT_WORD[target.repeat]} 반복되는 일정이라 앞으로의 일정이 모두 사라져요.`
      }
      pending={remove.isPending}
      error={deleteError}
      onClose={() => {
        setConfirming(false)
        setDeleteError(null)
      }}
      onConfirm={() => remove.mutate(undefined, { onSuccess: close, onError: (e) => setDeleteError((e as { message?: string }).message ?? ERROR_MESSAGE) })}
    />
  )

  if (!data.hasAny) {
    return (
      <main className="mx-auto max-w-[1200px] px-6 py-8">
        <h1 className="text-[22px] font-bold text-ink">일정</h1>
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
            <rect x="3" y="5" width="18" height="16" rx="2" />
            <path d="M3 10h18M8 3v4M16 3v4" />
          </svg>
          <p className="mb-2 text-body font-bold text-ink">등록된 일정이 없어요</p>
          <p className="mb-6 text-body text-ink-secondary">서류 제출, 거래처 연락처럼 잊기 쉬운 일을 등록해 두세요.</p>
          <button
            type="button"
            className="h-button rounded-button bg-primary px-6 text-body font-bold text-surface"
            onClick={() => setEditing('new')}
          >
            첫 일정 추가하기
          </button>
        </section>
        {modal}
      </main>
    )
  }

  return (
    <main className="mx-auto max-w-[1200px] px-6 py-8">
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-[22px] font-bold text-ink">일정</h1>
        <button
          type="button"
          className="h-button rounded-button bg-primary px-5 text-body font-bold text-surface"
          onClick={() => setEditing('new')}
        >
          + 일정 추가
        </button>
      </div>
      <div className="mb-4 flex gap-4">
        <CountCard label="오늘 할 일" count={data.counts.today} />
        <CountCard label="이번 주" count={data.counts.thisWeek} />
      </div>
      <section className="rounded-card border border-line bg-surface p-6">
        <h2 className="mb-2 text-[18px] font-bold text-ink">다가오는 일정</h2>
        {groups.map((g) => (
          <div key={g.label} className="mt-4">
            <h3 className="mb-1 text-caption font-bold text-ink-tertiary">{g.label}</h3>
            {g.items.map((item) => (
              <ScheduleRow key={item.id} storeId={storeId} item={item} onEdit={() => setEditing(item.id)} />
            ))}
          </div>
        ))}
      </section>
      {modal}
      {confirm}
    </main>
  )
}
