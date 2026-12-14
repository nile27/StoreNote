import { describe, expect, it } from 'vitest';
import { calculateLabor, monthRange, weekRange } from './labor.js';

const d = (s: string) => new Date(`${s}T00:00:00Z`);

const staffOf = (id: string, hourlyWage: number, endedOn: Date | null = null) => ({
  id,
  name: `직원-${id}`,
  hourlyWage,
  endedOn,
});

// 월(1)·수(3) 10~15시 (300분)
const monWedShifts = (staffId: string, from = '2026-01-01') =>
  [1, 3].map((weekday) => ({
    staffId,
    weekday,
    startMinute: 600,
    endMinute: 900,
    effectiveFrom: d(from),
    effectiveTo: null,
  }));

const DEC = { from: d('2026-12-01'), to: d('2026-12-31') };

describe('calculateLabor', () => {
  it('근무표만: 월·수 5시간, 12월 9일 45시간 시급 10,500 → 472,500원', () => {
    const r = calculateLabor({
      ...DEC,
      staff: [staffOf('a', 10500)],
      shifts: monWedShifts('a'),
      workChanges: [],
    });
    expect(r.staff).toHaveLength(1);
    expect(r.staff[0]).toMatchObject({
      staffId: 'a',
      workDays: 9,
      scheduledMinutes: 2700,
      changeMinutes: 0,
      totalMinutes: 2700,
      pay: 472500,
    });
    expect(r.total).toEqual({ scheduledMinutes: 2700, changeMinutes: 0, totalMinutes: 2700, pay: 472500 });
  });

  it('± 기록: 근무일 +90, 근무 없는 날(화 12/1) +120 → 근무일 10, change +210', () => {
    const r = calculateLabor({
      ...DEC,
      staff: [staffOf('a', 10500)],
      shifts: monWedShifts('a'),
      workChanges: [
        { staffId: 'a', workDate: d('2026-12-02'), minutesDelta: 90, isAbsence: false },
        { staffId: 'a', workDate: d('2026-12-01'), minutesDelta: 120, isAbsence: false },
      ],
    });
    expect(r.staff[0]).toMatchObject({
      workDays: 10,
      scheduledMinutes: 2700,
      changeMinutes: 210,
      totalMinutes: 2910,
      pay: 509250,
    });
  });

  it('감소가 근무보다 큼: 5시간 근무일 -360 → day 0, change -300, 근무일 제외', () => {
    const r = calculateLabor({
      ...DEC,
      staff: [staffOf('a', 10500)],
      shifts: monWedShifts('a'),
      workChanges: [{ staffId: 'a', workDate: d('2026-12-07'), minutesDelta: -360, isAbsence: false }],
    });
    expect(r.staff[0]).toMatchObject({
      workDays: 8,
      scheduledMinutes: 2700,
      changeMinutes: -300,
      totalMinutes: 2400,
      pay: 420000,
    });
  });

  it('결근: 그날 5시간 → day 0, change -300, 근무일 제외', () => {
    const r = calculateLabor({
      ...DEC,
      staff: [staffOf('a', 10500)],
      shifts: monWedShifts('a'),
      workChanges: [{ staffId: 'a', workDate: d('2026-12-07'), minutesDelta: 0, isAbsence: true }],
    });
    expect(r.staff[0]).toMatchObject({
      workDays: 8,
      scheduledMinutes: 2700,
      changeMinutes: -300,
      totalMinutes: 2400,
      pay: 420000,
    });
  });

  it('퇴사: endedOn 12/16 당일까지 포함, 12/17 부터 제외 (12/2,7,9,14,16 = 5일)', () => {
    const r = calculateLabor({
      ...DEC,
      staff: [staffOf('a', 10500, d('2026-12-16'))],
      shifts: monWedShifts('a'),
      workChanges: [],
    });
    expect(r.staff[0]).toMatchObject({
      workDays: 5,
      scheduledMinutes: 1500,
      totalMinutes: 1500,
      pay: 262500,
    });
  });

  it('퇴사: endedOn 11/30 (기간 전) 직원은 결과에서 빠짐', () => {
    const r = calculateLabor({
      ...DEC,
      staff: [staffOf('a', 10500, d('2026-11-30')), staffOf('b', 10500)],
      shifts: [...monWedShifts('a'), ...monWedShifts('b')],
      workChanges: [],
    });
    expect(r.staff.map((s) => s.staffId)).toEqual(['b']);
    expect(r.total.totalMinutes).toBe(2700);
  });

  it('기간 밖: 11/30·1/1 기록 무시, effectiveFrom 12/15 근무는 15일부터 (12/16,21,23,28,30 = 5일)', () => {
    const r = calculateLabor({
      ...DEC,
      staff: [staffOf('a', 10500)],
      shifts: monWedShifts('a', '2026-12-15'),
      workChanges: [
        { staffId: 'a', workDate: d('2026-11-30'), minutesDelta: 60, isAbsence: false },
        { staffId: 'a', workDate: d('2027-01-01'), minutesDelta: 60, isAbsence: false },
        { staffId: 'a', workDate: d('2027-01-01'), minutesDelta: 0, isAbsence: true },
      ],
    });
    expect(r.staff[0]).toMatchObject({
      workDays: 5,
      scheduledMinutes: 1500,
      changeMinutes: 0,
      totalMinutes: 1500,
      pay: 262500,
    });
  });

  it('버림: 시급 10,333 × 30분 = 5,166, 합계는 직원별 합', () => {
    const r = calculateLabor({
      from: d('2026-12-07'),
      to: d('2026-12-07'),
      staff: [staffOf('a', 10333), staffOf('b', 10000)],
      shifts: [
        { staffId: 'a', weekday: 1, startMinute: 600, endMinute: 630, effectiveFrom: d('2026-01-01'), effectiveTo: null },
        { staffId: 'b', weekday: 1, startMinute: 600, endMinute: 645, effectiveFrom: d('2026-01-01'), effectiveTo: null },
      ],
      workChanges: [],
    });
    expect(r.staff[0].pay).toBe(5166);
    expect(r.staff[1].pay).toBe(7500);
    expect(r.total).toEqual({ scheduledMinutes: 75, changeMinutes: 0, totalMinutes: 75, pay: 12666 });
  });

  it('근무 수정 이력: 12/1~12/14 줄 10~15시, 12/15~ 줄 10~12시 → 앞뒤 각각 반영', () => {
    // 월(1)·화(2) 기준. 앞 줄: 12/1,7,8,14 = 4일 × 300. 뒤 줄: 12/15,21,22,28,29 = 5일 × 120
    const rows = (weekday: number) => [
      { staffId: 'a', weekday, startMinute: 600, endMinute: 900, effectiveFrom: d('2026-01-01'), effectiveTo: d('2026-12-15') },
      { staffId: 'a', weekday, startMinute: 600, endMinute: 720, effectiveFrom: d('2026-12-15'), effectiveTo: null },
    ];
    const r = calculateLabor({
      ...DEC,
      staff: [staffOf('a', 10000)],
      shifts: [...rows(1), ...rows(2)],
      workChanges: [],
    });
    expect(r.staff[0]).toMatchObject({
      workDays: 9,
      scheduledMinutes: 1800,
      totalMinutes: 1800,
      pay: 300000,
    });
  });

  it('여러 직원: 입력 순서 유지, 근무 없는 직원은 0일·0분·0원', () => {
    const r = calculateLabor({
      ...DEC,
      staff: [staffOf('c', 10000), staffOf('a', 10500), staffOf('b', 9000)],
      shifts: monWedShifts('a'),
      workChanges: [],
    });
    expect(r.staff.map((s) => s.staffId)).toEqual(['c', 'a', 'b']);
    expect(r.staff[0]).toMatchObject({ workDays: 0, scheduledMinutes: 0, changeMinutes: 0, totalMinutes: 0, pay: 0 });
    expect(r.staff[1].pay).toBe(472500);
    expect(r.staff[2]).toMatchObject({ workDays: 0, totalMinutes: 0, pay: 0 });
    expect(r.total.pay).toBe(472500);
  });
});

describe('monthRange', () => {
  it('2026-12-14 → 12/1~12/31', () => {
    expect(monthRange(d('2026-12-14'))).toEqual({ from: d('2026-12-01'), to: d('2026-12-31') });
  });
  it('2027-02-10 → 2/1~2/28', () => {
    expect(monthRange(d('2027-02-10'))).toEqual({ from: d('2027-02-01'), to: d('2027-02-28') });
  });
  it('2028-02-10 (윤년) → 2/1~2/29', () => {
    expect(monthRange(d('2028-02-10'))).toEqual({ from: d('2028-02-01'), to: d('2028-02-29') });
  });
});

describe('weekRange', () => {
  it('2026-12-14(월) → 12/14~12/20', () => {
    expect(weekRange(d('2026-12-14'))).toEqual({ from: d('2026-12-14'), to: d('2026-12-20') });
  });
  it('2026-12-20(일) → 12/14~12/20', () => {
    expect(weekRange(d('2026-12-20'))).toEqual({ from: d('2026-12-14'), to: d('2026-12-20') });
  });
});
