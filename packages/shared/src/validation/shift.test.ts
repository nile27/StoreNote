// validateShiftInput 단위 테스트 (명세 03-2 성공 기준 9)
import { describe, expect, it } from 'vitest';
import { validateShiftInput } from './shift.js';

const TODAY = '2026-12-16';
const NO_STAFF = '직원을 골라 주세요.';
const NO_WEEKDAY = '요일을 하나 이상 골라 주세요.';
const STEP = '시간은 30분 단위로 골라 주세요.';
const ORDER = '종료 시간은 시작 시간보다 늦어야 해요.';
const NO_DATE = '적용 시작일을 골라 주세요.';
const PAST = '적용 시작일은 오늘부터 고를 수 있어요.';

const valid = { staffId: 's1', weekdays: [1, 3], startMinute: 600, endMinute: 900, effectiveFrom: TODAY };

function messages(input: unknown, today = TODAY): string[] {
  const r = validateShiftInput(input, today);
  return r.ok ? [] : r.errors.map((e) => e.message);
}

describe('validateShiftInput', () => {
  it('정상 입력: ok, 값 그대로 반환', () => {
    expect(validateShiftInput(valid, TODAY)).toEqual({ ok: true, value: valid });
  });

  it('요일 중복 제거', () => {
    const r = validateShiftInput({ ...valid, weekdays: [1, 1, 3, 3, 1] }, TODAY);
    expect(r.ok).toBe(true);
    if (r.ok) expect([...r.value.weekdays].sort()).toEqual([1, 3]);
  });

  it('직원 빈 문자열·없음: "직원을 골라 주세요."', () => {
    expect(messages({ ...valid, staffId: '' })).toContain(NO_STAFF);
    expect(messages({ ...valid, staffId: undefined })).toContain(NO_STAFF);
  });

  it('요일 빈 배열·범위 밖·정수 아님: "요일을 하나 이상 골라 주세요."', () => {
    expect(messages({ ...valid, weekdays: [] })).toContain(NO_WEEKDAY);
    expect(messages({ ...valid, weekdays: [7] })).toContain(NO_WEEKDAY);
    expect(messages({ ...valid, weekdays: [-1] })).toContain(NO_WEEKDAY);
    expect(messages({ ...valid, weekdays: [1.5] })).toContain(NO_WEEKDAY);
  });

  it('30분 단위 아님: "시간은 30분 단위로 골라 주세요."', () => {
    expect(messages({ ...valid, endMinute: 615 })).toContain(STEP);
    expect(messages({ ...valid, startMinute: 595 })).toContain(STEP);
  });

  it('1440 초과·음수·정수 아님: "시간은 30분 단위로 골라 주세요."', () => {
    expect(messages({ ...valid, endMinute: 1470 })).toContain(STEP);
    expect(messages({ ...valid, startMinute: -30 })).toContain(STEP);
    expect(messages({ ...valid, endMinute: 900.5 })).toContain(STEP);
  });

  it('종료 ≤ 시작: "종료 시간은 시작 시간보다 늦어야 해요."', () => {
    expect(messages({ ...valid, startMinute: 900, endMinute: 900 })).toContain(ORDER);
    expect(messages({ ...valid, startMinute: 900, endMinute: 600 })).toContain(ORDER);
  });

  it('경계: 0~1440(00:00~24:00) 통과', () => {
    expect(validateShiftInput({ ...valid, startMinute: 0, endMinute: 1440 }, TODAY).ok).toBe(true);
  });

  it('경계: 0~0 은 종료 ≤ 시작으로 실패, 1410~1440 통과', () => {
    expect(messages({ ...valid, startMinute: 0, endMinute: 0 })).toContain(ORDER);
    expect(validateShiftInput({ ...valid, startMinute: 1410, endMinute: 1440 }, TODAY).ok).toBe(true);
  });

  it('적용 시작일이 today 당일: 통과', () => {
    expect(validateShiftInput({ ...valid, effectiveFrom: TODAY }, TODAY).ok).toBe(true);
  });

  it('적용 시작일이 today 전날: "적용 시작일은 오늘부터 고를 수 있어요."', () => {
    expect(messages({ ...valid, effectiveFrom: '2026-12-15' })).toContain(PAST);
  });

  it('적용 시작일이 없는 날짜·형식 오류·빈 값: "적용 시작일을 골라 주세요."', () => {
    expect(messages({ ...valid, effectiveFrom: '2026-02-30' })).toContain(NO_DATE);
    expect(messages({ ...valid, effectiveFrom: '2026/12/20' })).toContain(NO_DATE);
    expect(messages({ ...valid, effectiveFrom: '' })).toContain(NO_DATE);
    expect(messages({ ...valid, effectiveFrom: undefined })).toContain(NO_DATE);
  });

  it('객체 아닌 입력: 실패', () => {
    expect(validateShiftInput(null, TODAY).ok).toBe(false);
    expect(validateShiftInput('x', TODAY).ok).toBe(false);
  });
});
