type ShiftRow = {
  weekday: number;
  startMinute: number;
  endMinute: number;
  effectiveFrom: Date;
  effectiveTo: Date | null;
};

// 그날(UTC 자정) 적용되는 근무 줄. effectiveFrom ≤ date < effectiveTo, 요일 일치
export function shiftsOn<T extends ShiftRow>(shifts: T[], date: Date): T[] {
  const weekday = date.getUTCDay();
  return shifts.filter(
    (s) =>
      s.weekday === weekday &&
      s.effectiveFrom.getTime() <= date.getTime() &&
      (s.effectiveTo === null || s.effectiveTo.getTime() > date.getTime()),
  );
}

// 그날(UTC 자정) 적용되는 근무 분 합
export function scheduledMinutesOn(shifts: ShiftRow[], date: Date): number {
  return shiftsOn(shifts, date).reduce((total, s) => total + (s.endMinute - s.startMinute), 0);
}
