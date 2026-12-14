type ShiftRow = {
  weekday: number;
  startMinute: number;
  endMinute: number;
  effectiveFrom: Date;
  effectiveTo: Date | null;
};

// 그날(UTC 자정) 적용되는 근무 분 합. effectiveFrom ≤ date < effectiveTo, 요일 일치
export function scheduledMinutesOn(shifts: ShiftRow[], date: Date): number {
  const weekday = date.getUTCDay();
  let total = 0;
  for (const s of shifts) {
    if (s.weekday !== weekday) continue;
    if (s.effectiveFrom.getTime() > date.getTime()) continue;
    if (s.effectiveTo !== null && s.effectiveTo.getTime() <= date.getTime()) continue;
    total += s.endMinute - s.startMinute;
  }
  return total;
}
