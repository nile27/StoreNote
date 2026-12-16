// validateScheduleInput 단위 테스트 (명세 07-1 성공 기준 5, REQ-CAL-01-01)
import { describe, expect, it } from 'vitest';
import { validateScheduleInput } from './schedule.js';

const NAME_EMPTY = '일정 이름을 입력해 주세요.';
const NAME_LONG = '일정 이름은 30자까지 입력할 수 있어요.';
const DATE_MESSAGE = '날짜를 골라 주세요.';
const REPEAT_MESSAGE = '반복을 골라 주세요.';

const base = { title: '서류 제출', startDate: '2026-12-10', repeat: 'ONCE' };

const messages = (r: { ok: boolean; errors?: { message: string }[] }) => (r.errors ?? []).map((e) => e.message);

describe('validateScheduleInput', () => {
  it('5: 정상 입력(네 반복 값) 통과, 값 그대로 반환', () => {
    for (const repeat of ['ONCE', 'WEEKLY', 'MONTHLY', 'YEARLY']) {
      const input = { ...base, repeat };
      expect(validateScheduleInput(input)).toEqual({ ok: true, value: input });
    }
  });

  it('5: 이름 앞뒤 공백 제거', () => {
    expect(validateScheduleInput({ ...base, title: '  서류 제출 ' })).toEqual({ ok: true, value: base });
  });

  it('5: 이름 빈 값·공백만 실패, 메시지 "일정 이름을 입력해 주세요."', () => {
    for (const title of ['', '   ']) {
      const r = validateScheduleInput({ ...base, title });
      expect(r.ok).toBe(false);
      expect(messages(r)).toContain(NAME_EMPTY);
    }
  });

  it('5: 이름 30자 통과, 31자 실패 "일정 이름은 30자까지 입력할 수 있어요."', () => {
    expect(validateScheduleInput({ ...base, title: 'ㄱ'.repeat(30) }).ok).toBe(true);
    const r = validateScheduleInput({ ...base, title: 'ㄱ'.repeat(31) });
    expect(r.ok).toBe(false);
    expect(messages(r)).toContain(NAME_LONG);
  });

  it('5: 이름이 문자열 아님 실패', () => {
    expect(validateScheduleInput({ ...base, title: 123 }).ok).toBe(false);
    expect(validateScheduleInput({ ...base, title: null }).ok).toBe(false);
  });

  it('5: 없는 날짜("2026-02-30")·형식 틀림·빈 값 실패 "날짜를 골라 주세요."', () => {
    for (const startDate of ['2026-02-30', '2026-13-01', '2026/12/10', '', null, undefined]) {
      const r = validateScheduleInput({ ...base, startDate });
      expect(r.ok).toBe(false);
      expect(messages(r)).toContain(DATE_MESSAGE);
    }
  });

  it('5: 연도 범위 2000~2099: 2000-01-01·2099-12-31 통과', () => {
    for (const startDate of ['2000-01-01', '2099-12-31']) {
      expect(validateScheduleInput({ ...base, startDate }).ok).toBe(true);
    }
  });

  it('5: 연도 범위 밖(1999-12-31, 2100-01-01, 0050-03-01) 실패 "날짜를 골라 주세요."', () => {
    for (const startDate of ['1999-12-31', '2100-01-01', '0050-03-01']) {
      const r = validateScheduleInput({ ...base, startDate });
      expect(r.ok).toBe(false);
      expect(messages(r)).toContain(DATE_MESSAGE);
    }
  });

  it('5: 윤년 2월 29일 통과, 평년 2월 29일 실패', () => {
    expect(validateScheduleInput({ ...base, startDate: '2028-02-29' }).ok).toBe(true);
    expect(validateScheduleInput({ ...base, startDate: '2027-02-29' }).ok).toBe(false);
  });

  it('5: repeat "DAILY"·소문자·빈 값·없음 실패 "반복을 골라 주세요."', () => {
    for (const repeat of ['DAILY', 'weekly', '', null, undefined]) {
      const r = validateScheduleInput({ ...base, repeat });
      expect(r.ok).toBe(false);
      expect(messages(r)).toContain(REPEAT_MESSAGE);
    }
  });

  it('5: 여러 항목이 동시에 틀리면 오류가 각각 담김', () => {
    const r = validateScheduleInput({ title: '', startDate: '2026-02-30', repeat: 'DAILY' });
    expect(r.ok).toBe(false);
    expect(messages(r)).toEqual(expect.arrayContaining([NAME_EMPTY, DATE_MESSAGE, REPEAT_MESSAGE]));
  });

  it('5: 입력이 객체 아님 실패', () => {
    expect(validateScheduleInput(null).ok).toBe(false);
    expect(validateScheduleInput('x').ok).toBe(false);
  });
});
