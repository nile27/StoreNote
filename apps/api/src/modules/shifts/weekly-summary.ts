import type { WeeklySummary } from '@gagenote/shared';

type ShiftLine = { staffId: string; weekday: number; startMinute: number; endMinute: number };
type StaffWage = { id: string; hourlyWage: number };

// 표 범위 10~21시
const FIRST_HOUR = 10;
const HOURS = 12;
const DAYS = 7;

const emptyGrid = <T>(fill: T): T[][] => Array.from({ length: DAYS }, () => Array<T>(HOURS).fill(fill));
// 행 월=0 … 일=6 (weekday 0=일)
const rowOf = (weekday: number) => (weekday + 6) % 7;

// 근무 줄 → 시간대 인원 표, 직원별 시간·주급, 합계. 시간 칸 [h*60, h*60+60) 과 근무 [start, end) 가 겹치면 근무 칸
export function summarizeWeek(shifts: ShiftLine[], staff: StaffWage[]): WeeklySummary {
  const cells = emptyGrid(0);
  const rows = staff.map((s) => ({ staffId: s.id, weeklyMinutes: 0, weeklyPay: 0, cells: emptyGrid(false) }));
  const byId = new Map(rows.map((r) => [r.staffId, r]));

  for (const line of shifts) {
    const row = byId.get(line.staffId);
    if (!row) continue;
    row.weeklyMinutes += line.endMinute - line.startMinute;
    const r = rowOf(line.weekday);
    for (let c = 0; c < HOURS; c++) {
      const from = (FIRST_HOUR + c) * 60;
      if (line.startMinute < from + 60 && line.endMinute > from) row.cells[r][c] = true;
    }
  }

  const wageOf = new Map(staff.map((s) => [s.id, s.hourlyWage]));
  let totalMinutes = 0;
  let totalPay = 0;
  for (const row of rows) {
    row.weeklyPay = Math.floor((row.weeklyMinutes * (wageOf.get(row.staffId) ?? 0)) / 60);
    totalMinutes += row.weeklyMinutes;
    totalPay += row.weeklyPay;
    for (let r = 0; r < DAYS; r++) for (let c = 0; c < HOURS; c++) if (row.cells[r][c]) cells[r][c] += 1;
  }
  return { cells, staff: rows, totalMinutes, totalPay };
}
