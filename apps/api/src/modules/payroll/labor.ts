import { scheduledMinutesOn } from '../work-changes/scheduled-minutes.js';

const DAY_MS = 24 * 60 * 60 * 1000;

type LaborStaff = { id: string; name: string; hourlyWage: number; endedOn: Date | null };
type LaborShift = {
  staffId: string;
  weekday: number;
  startMinute: number;
  endMinute: number;
  effectiveFrom: Date;
  effectiveTo: Date | null;
};
type LaborChange = { staffId: string; workDate: Date; minutesDelta: number; isAbsence: boolean };

export type LaborInput = {
  from: Date;
  to: Date;
  staff: LaborStaff[];
  shifts: LaborShift[];
  workChanges: LaborChange[];
};

export type LaborStaffResult = {
  staffId: string;
  name: string;
  hourlyWage: number;
  workDays: number;
  scheduledMinutes: number;
  changeMinutes: number;
  totalMinutes: number;
  pay: number;
};

export type LaborResult = {
  staff: LaborStaffResult[];
  total: { scheduledMinutes: number; changeMinutes: number; totalMinutes: number; pay: number };
};

// 기간 안 직원별 근무일·시간·급여 계산 (순수 함수)
export function calculateLabor(input: LaborInput): LaborResult {
  const { from, to } = input;
  const staff: LaborStaffResult[] = [];

  for (const s of input.staff) {
    if (s.endedOn !== null && s.endedOn.getTime() < from.getTime()) continue;

    const shifts = input.shifts.filter((x) => x.staffId === s.id);
    const changes = input.workChanges.filter((x) => x.staffId === s.id);
    let workDays = 0;
    let scheduledMinutes = 0;
    let changeMinutes = 0;
    let totalMinutes = 0;

    for (let t = from.getTime(); t <= to.getTime(); t += DAY_MS) {
      if (s.endedOn !== null && t > s.endedOn.getTime()) break;
      const date = new Date(t);
      const scheduled = scheduledMinutesOn(shifts, date);
      const dayChanges = changes.filter((c) => c.workDate.getTime() === t);
      const absent = dayChanges.some((c) => c.isAbsence);
      const delta = dayChanges.reduce((sum, c) => sum + c.minutesDelta, 0);
      const day = absent ? 0 : Math.max(0, scheduled + delta);

      if (day > 0) workDays += 1;
      scheduledMinutes += scheduled;
      changeMinutes += day - scheduled;
      totalMinutes += day;
    }

    staff.push({
      staffId: s.id,
      name: s.name,
      hourlyWage: s.hourlyWage,
      workDays,
      scheduledMinutes,
      changeMinutes,
      totalMinutes,
      pay: Math.floor((totalMinutes * s.hourlyWage) / 60),
    });
  }

  const total = staff.reduce(
    (acc, s) => ({
      scheduledMinutes: acc.scheduledMinutes + s.scheduledMinutes,
      changeMinutes: acc.changeMinutes + s.changeMinutes,
      totalMinutes: acc.totalMinutes + s.totalMinutes,
      pay: acc.pay + s.pay,
    }),
    { scheduledMinutes: 0, changeMinutes: 0, totalMinutes: 0, pay: 0 },
  );

  return { staff, total };
}

// 그 달 1일~말일 (UTC 자정)
export function monthRange(today: Date): { from: Date; to: Date } {
  const y = today.getUTCFullYear();
  const m = today.getUTCMonth();
  return { from: new Date(Date.UTC(y, m, 1)), to: new Date(Date.UTC(y, m + 1, 0)) };
}

// 그 주 월~일 (UTC 자정)
export function weekRange(today: Date): { from: Date; to: Date } {
  const offset = (today.getUTCDay() + 6) % 7;
  const from = new Date(today.getTime() - offset * DAY_MS);
  return { from, to: new Date(from.getTime() + 6 * DAY_MS) };
}
