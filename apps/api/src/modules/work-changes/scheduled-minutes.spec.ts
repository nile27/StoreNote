// 그날 적용 근무 분 합 순수 함수 단위 테스트 (명세 04-1 기준 1, REQ-ATT-01-03)
// 입력: shifts {weekday, startMinute, endMinute, effectiveFrom: Date, effectiveTo: Date | null}[] (UTC 자정), date: Date (UTC 자정)
import { scheduledMinutesOn } from './scheduled-minutes.js';

const WED = 3;
const d = (s: string) => new Date(`${s}T00:00:00Z`);
// 2026-12-16 = 수요일
const DATE = d('2026-12-16');

const shift = (weekday: number, start: number, end: number, from: string, to: string | null = null) => ({
  weekday,
  startMinute: start,
  endMinute: end,
  effectiveFrom: d(from),
  effectiveTo: to ? d(to) : null,
});

describe('scheduledMinutesOn', () => {
  const twoLines = [shift(WED, 600, 840, '2026-12-01'), shift(WED, 1080, 1320, '2026-12-01')];

  it('수요일 10~14, 18~22 두 줄 → 그 수요일 480', () => {
    expect(scheduledMinutesOn(twoLines, DATE)).toBe(480);
  });

  it('적용 시작 전 날: 0', () => {
    expect(scheduledMinutesOn([shift(WED, 600, 840, '2026-12-17')], DATE)).toBe(0);
  });

  it('effectiveFrom 당일: 포함', () => {
    expect(scheduledMinutesOn([shift(WED, 600, 840, '2026-12-16')], DATE)).toBe(240);
  });

  it('effectiveTo 당일: 0 (그 전날은 포함)', () => {
    const closed = [shift(WED, 600, 840, '2026-12-01', '2026-12-16')];
    expect(scheduledMinutesOn(closed, DATE)).toBe(0);
    expect(scheduledMinutesOn(closed, d('2026-12-09'))).toBe(240);
  });

  it('다른 요일 근무: 0', () => {
    expect(scheduledMinutesOn([shift(1, 600, 840, '2026-12-01'), shift(4, 600, 840, '2026-12-01')], DATE)).toBe(0);
  });

  it('근무 없음: 0', () => {
    expect(scheduledMinutesOn([], DATE)).toBe(0);
  });
});
