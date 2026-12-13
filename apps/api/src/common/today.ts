// 오늘(Asia/Seoul 날짜)을 Date 칸 값(UTC 자정)으로 반환. now 주입 가능
export function todayInSeoul(now: Date = new Date()): Date {
  const ymd = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  return new Date(`${ymd}T00:00:00Z`);
}
