// 월 범위·월 사용량 순수 함수 단위 테스트 (명세 05-1 성공 기준 1~2)
import { monthUsage, seoulMonthRange } from './stock.js';

describe('seoulMonthRange', () => {
  it('서울 기준 1월 1일(2026-12-31T15:30Z) → 2027-01 범위', () => {
    const { from, to } = seoulMonthRange(new Date('2026-12-31T15:30:00Z'));
    expect(from.toISOString()).toBe('2026-12-31T15:00:00.000Z');
    expect(to.toISOString()).toBe('2027-01-31T15:00:00.000Z');
  });

  it('2026-12-14T03:00Z → 2026-11-30T15:00Z ≤ x < 2026-12-31T15:00Z', () => {
    const { from, to } = seoulMonthRange(new Date('2026-12-14T03:00:00Z'));
    expect(from.toISOString()).toBe('2026-11-30T15:00:00.000Z');
    expect(to.toISOString()).toBe('2026-12-31T15:00:00.000Z');
  });

  it('UTC 로는 전달 말일이어도 서울 기준 달 사용 (2026-11-30T15:00Z 는 12월)', () => {
    const { from } = seoulMonthRange(new Date('2026-11-30T15:00:00Z'));
    expect(from.toISOString()).toBe('2026-11-30T15:00:00.000Z');
  });
});

describe('monthUsage', () => {
  it('delta [-3, +5, -2] → 5 (감소만 절댓값 합)', () => {
    expect(monthUsage([-3, 5, -2])).toBe(5);
  });

  it('감소 없음 → 0', () => {
    expect(monthUsage([5, 1])).toBe(0);
    expect(monthUsage([])).toBe(0);
  });
});
