const SEOUL_OFFSET_MS = 9 * 60 * 60 * 1000;

// now 가 속한 서울 달의 [from, to). 서울은 UTC+9 고정 (일광절약 없음)
export function seoulMonthRange(now: Date = new Date()): {
  from: Date;
  to: Date;
} {
  const seoul = new Date(now.getTime() + SEOUL_OFFSET_MS);
  const year = seoul.getUTCFullYear();
  const month = seoul.getUTCMonth();
  return {
    from: new Date(Date.UTC(year, month, 1) - SEOUL_OFFSET_MS),
    to: new Date(Date.UTC(year, month + 1, 1) - SEOUL_OFFSET_MS),
  };
}

// 감소(delta < 0)만 절댓값으로 합산
export function monthUsage(deltas: number[]): number {
  return deltas.reduce((sum, d) => (d < 0 ? sum - d : sum), 0);
}
