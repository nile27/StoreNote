// validateWorkChangeInput 단위 테스트 (명세 04-1 기준 2, REQ-ATT-01-01·02)
import { describe, expect, it } from 'vitest';
import { validateWorkChangeInput } from './work-change.js';

const NO_STAFF = '직원을 골라 주세요.';
const NO_DATE = '날짜를 골라 주세요.';
const STEP = '변경 시간은 30분 단위로 정해 주세요.';
const MEMO = '메모는 100자까지 쓸 수 있어요.';

const valid = { staffId: 's1', workDate: '2026-12-16', minutesDelta: 90, memo: '마감 도움' };

function messages(input: unknown): string[] {
  const r = validateWorkChangeInput(input);
  return r.ok ? [] : r.errors.map((e) => e.message);
}

describe('validateWorkChangeInput', () => {
  it('정상 ± 기록: ok, isAbsence false, 값 그대로', () => {
    const r = validateWorkChangeInput(valid);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value).toMatchObject({ staffId: 's1', workDate: '2026-12-16', minutesDelta: 90, memo: '마감 도움' });
      expect(r.value.isAbsence).toBeFalsy();
    }
  });

  it('음수 −30·−1440·1440 경계: 통과', () => {
    expect(validateWorkChangeInput({ ...valid, minutesDelta: -30 }).ok).toBe(true);
    expect(validateWorkChangeInput({ ...valid, minutesDelta: -1440 }).ok).toBe(true);
    expect(validateWorkChangeInput({ ...valid, minutesDelta: 1440 }).ok).toBe(true);
  });

  it('결근: minutesDelta 무시, 0 으로 저장', () => {
    const r = validateWorkChangeInput({ staffId: 's1', workDate: '2026-12-16', isAbsence: true, minutesDelta: 15 });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.isAbsence).toBe(true);
      expect(r.value.minutesDelta).toBe(0);
    }
  });

  it('결근: minutesDelta 없어도 통과', () => {
    expect(validateWorkChangeInput({ staffId: 's1', workDate: '2026-12-16', isAbsence: true }).ok).toBe(true);
  });

  it('minutesDelta 0: "변경 시간은 30분 단위로 정해 주세요."', () => {
    expect(messages({ ...valid, minutesDelta: 0 })).toContain(STEP);
  });

  it('minutesDelta 15: 30분 단위 아님 실패', () => {
    expect(messages({ ...valid, minutesDelta: 15 })).toContain(STEP);
  });

  it('minutesDelta 1470·−1470: 범위 밖 실패', () => {
    expect(messages({ ...valid, minutesDelta: 1470 })).toContain(STEP);
    expect(messages({ ...valid, minutesDelta: -1470 })).toContain(STEP);
  });

  it('minutesDelta 없음·정수 아님: 실패', () => {
    expect(messages({ ...valid, minutesDelta: undefined })).toContain(STEP);
    expect(messages({ ...valid, minutesDelta: 30.5 })).toContain(STEP);
  });

  it('직원 빈 문자열·없음: "직원을 골라 주세요."', () => {
    expect(messages({ ...valid, staffId: '' })).toContain(NO_STAFF);
    expect(messages({ ...valid, staffId: undefined })).toContain(NO_STAFF);
  });

  it('날짜 2026-02-30·형식 오류·빈 값: "날짜를 골라 주세요."', () => {
    expect(messages({ ...valid, workDate: '2026-02-30' })).toContain(NO_DATE);
    expect(messages({ ...valid, workDate: '2026/12/16' })).toContain(NO_DATE);
    expect(messages({ ...valid, workDate: '' })).toContain(NO_DATE);
    expect(messages({ ...valid, workDate: undefined })).toContain(NO_DATE);
  });

  it('과거·미래 날짜: 통과 (제한 없음)', () => {
    expect(validateWorkChangeInput({ ...valid, workDate: '2020-01-01' }).ok).toBe(true);
    expect(validateWorkChangeInput({ ...valid, workDate: '2030-12-31' }).ok).toBe(true);
  });

  it('메모 공백만: null 로 저장', () => {
    const r = validateWorkChangeInput({ ...valid, memo: '   ' });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.memo).toBeNull();
  });

  it('메모 없음: null, 앞뒤 공백 제거', () => {
    const none = validateWorkChangeInput({ staffId: 's1', workDate: '2026-12-16', minutesDelta: 30 });
    expect(none.ok).toBe(true);
    if (none.ok) expect(none.value.memo).toBeNull();
    const trimmed = validateWorkChangeInput({ ...valid, memo: '  마감  ' });
    expect(trimmed.ok).toBe(true);
    if (trimmed.ok) expect(trimmed.value.memo).toBe('마감');
  });

  it('메모 100자 통과, 101자 실패: "메모는 100자까지 쓸 수 있어요."', () => {
    expect(validateWorkChangeInput({ ...valid, memo: 'a'.repeat(100) }).ok).toBe(true);
    expect(messages({ ...valid, memo: 'a'.repeat(101) })).toContain(MEMO);
  });

  it('객체 아닌 입력: 실패', () => {
    expect(validateWorkChangeInput(null).ok).toBe(false);
    expect(validateWorkChangeInput('x').ok).toBe(false);
  });
});
