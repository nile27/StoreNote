// 날짜는 "YYYY-MM-DD" 문자열로 다룸. 계산은 UTC 자정 기준 (서버 today.ts 와 같음)
const WEEKDAY_NAMES = ['일', '월', '화', '수', '목', '금', '토']

const pad = (n: number) => String(n).padStart(2, '0')

export const toIso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`

// 오늘(Asia/Seoul)
export function seoulToday(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
}

export function parseIso(iso: string): { y: number; m: number; d: number } {
  const [y, m, d] = iso.split('-').map(Number)
  return { y, m, d }
}

// "2026년 12월 14일 (월)"
export function formatKoreanDate(iso: string): string {
  const { y, m, d } = parseIso(iso)
  const wd = WEEKDAY_NAMES[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]
  return `${y}년 ${m}월 ${d}일 (${wd})`
}

// "12월 14일 (월)"
export function formatMonthDay(iso: string): string {
  const { y, m, d } = parseIso(iso)
  const wd = WEEKDAY_NAMES[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]
  return `${m}월 ${d}일 (${wd})`
}

// 월~일 순서의 weekday 값 (0=일), 요일 이름은 weekday 로 조회
export const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0]
export const WEEKDAY_LABELS = WEEKDAY_NAMES
