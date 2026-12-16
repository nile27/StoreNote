// fixedCostOn 단위 테스트 (명세 06-2 성공 기준 1~5). 날짜는 UTC 자정 Date
import { fixedCostOn } from './fixed-cost-on.js';

const d = (s: string) => new Date(`${s}T00:00:00Z`);

type Cost = Parameters<typeof fixedCostOn>[0][number];
const cost = (extra: Partial<Cost> & Pick<Cost, 'cycle'>): Cost => ({
  amount: 1000,
  dueDay: null,
  startOn: d('2026-12-01'),
  endOn: null,
  ...extra,
});

describe('fixedCostOn', () => {
  it('1: DAILY 1,000 → 시작일부터 매일 1,000, 시작일 전날 0', () => {
    const c = [cost({ cycle: 'DAILY', startOn: d('2026-12-10') })];
    expect(fixedCostOn(c, d('2026-12-10'))).toBe(1000);
    expect(fixedCostOn(c, d('2026-12-11'))).toBe(1000);
    expect(fixedCostOn(c, d('2027-03-01'))).toBe(1000);
    expect(fixedCostOn(c, d('2026-12-09'))).toBe(0);
  });

  it('2: WEEKLY dueDay 1 → 월요일만 (2026-12-14 월)', () => {
    const c = [cost({ cycle: 'WEEKLY', dueDay: 1 })];
    expect(fixedCostOn(c, d('2026-12-14'))).toBe(1000);
    expect(fixedCostOn(c, d('2026-12-21'))).toBe(1000);
    for (const day of ['2026-12-13', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20']) {
      expect(fixedCostOn(c, d(day))).toBe(0);
    }
  });

  it('2: WEEKLY dueDay 0 → 일요일만', () => {
    const c = [cost({ cycle: 'WEEKLY', dueDay: 0 })];
    expect(fixedCostOn(c, d('2026-12-13'))).toBe(1000);
    expect(fixedCostOn(c, d('2026-12-14'))).toBe(0);
  });

  it('3: MONTHLY dueDay 25 → 25일만', () => {
    const c = [cost({ cycle: 'MONTHLY', dueDay: 25 })];
    expect(fixedCostOn(c, d('2026-12-25'))).toBe(1000);
    expect(fixedCostOn(c, d('2027-01-25'))).toBe(1000);
    expect(fixedCostOn(c, d('2026-12-24'))).toBe(0);
    expect(fixedCostOn(c, d('2026-12-26'))).toBe(0);
  });

  it('3: MONTHLY dueDay 31 → 2027-02-28·2026-04-30·2026-12-31 에 잡힘, 2026-12-30 에 안 잡힘', () => {
    const c = [cost({ cycle: 'MONTHLY', dueDay: 31, startOn: d('2026-01-01') })];
    expect(fixedCostOn(c, d('2027-02-28'))).toBe(1000);
    expect(fixedCostOn(c, d('2026-04-30'))).toBe(1000);
    expect(fixedCostOn(c, d('2026-12-31'))).toBe(1000);
    expect(fixedCostOn(c, d('2026-12-30'))).toBe(0);
    expect(fixedCostOn(c, d('2027-02-27'))).toBe(0);
  });

  it('3: MONTHLY dueDay 31 → 윤년 2028-02-29 에 잡힘, 2028-02-28 에 안 잡힘', () => {
    const c = [cost({ cycle: 'MONTHLY', dueDay: 31, startOn: d('2026-01-01') })];
    expect(fixedCostOn(c, d('2028-02-29'))).toBe(1000);
    expect(fixedCostOn(c, d('2028-02-28'))).toBe(0);
  });

  it('4: endOn 2026-12-15 → 12-15 잡힘, 12-16 안 잡힘', () => {
    const c = [cost({ cycle: 'DAILY', endOn: d('2026-12-15') })];
    expect(fixedCostOn(c, d('2026-12-14'))).toBe(1000);
    expect(fixedCostOn(c, d('2026-12-15'))).toBe(1000);
    expect(fixedCostOn(c, d('2026-12-16'))).toBe(0);
  });

  it('5: 여러 고정비 합산, 안 맞는 줄은 제외', () => {
    const c = [
      cost({ cycle: 'DAILY', amount: 35000 }),
      cost({ cycle: 'WEEKLY', dueDay: 1, amount: 300000 }),
      cost({ cycle: 'MONTHLY', dueDay: 14, amount: 2200000 }),
      cost({ cycle: 'MONTHLY', dueDay: 20, amount: 999 }),
      cost({ cycle: 'DAILY', amount: 7, endOn: d('2026-12-13') }),
    ];
    expect(fixedCostOn(c, d('2026-12-14'))).toBe(35000 + 300000 + 2200000);
    expect(fixedCostOn(c, d('2026-12-15'))).toBe(35000);
  });

  it('5: 줄 없음 → 0', () => {
    expect(fixedCostOn([], d('2026-12-14'))).toBe(0);
  });
});
