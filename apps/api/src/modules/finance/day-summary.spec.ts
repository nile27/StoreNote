// daySummary 단위 테스트 (명세 06-1 성공 기준 1). 인자는 금액 배열
import { daySummary } from './day-summary.js';

describe('daySummary', () => {
  it('1: 매출 [648000, 289000, 101000]·지출 [9000, 15500] → 1,038,000 / 24,500 / 1,013,500', () => {
    expect(daySummary([648000, 289000, 101000], [9000, 15500])).toEqual({
      salesTotal: 1038000,
      expenseTotal: 24500,
      net: 1013500,
    });
  });

  it('1: 줄 없음 → 0 / 0 / 0', () => {
    expect(daySummary([], [])).toEqual({ salesTotal: 0, expenseTotal: 0, net: 0 });
  });

  it('1: 매출 0·지출 5,000 → net −5,000', () => {
    expect(daySummary([], [5000])).toEqual({ salesTotal: 0, expenseTotal: 5000, net: -5000 });
    expect(daySummary([0], [5000]).net).toBe(-5000);
  });
});
