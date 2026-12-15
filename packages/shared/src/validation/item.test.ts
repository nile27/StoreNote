// validateItemInput 단위 테스트 (명세 05-1 성공 기준 3)
import { describe, expect, it } from 'vitest';
import { validateItemInput } from './item.js';

const BASE_RANGE = '기준 재고는 0에서 1,000,000 사이로 입력해 주세요.';
const CURRENT_RANGE = '남은 수량은 0에서 1,000,000 사이로 입력해 주세요.';
const ok = { name: '대파', unit: '단', baseQty: 20, currentQty: 9 };

describe('validateItemInput', () => {
  it('정상 입력: ok, name·unit·baseQty·currentQty 반환', () => {
    expect(validateItemInput(ok)).toEqual({ ok: true, value: ok });
  });

  it('이름·단위 앞뒤 공백 제거', () => {
    expect(validateItemInput({ ...ok, name: '  대파 ', unit: ' 단  ' })).toEqual({ ok: true, value: ok });
  });

  it('빈 이름·공백 이름: 실패, 메시지 "품목 이름을 입력해 주세요."', () => {
    for (const name of ['', '   ']) {
      const r = validateItemInput({ ...ok, name });
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.errors[0]).toEqual({ field: 'name', message: '품목 이름을 입력해 주세요.' });
    }
  });

  it('이름 30자 통과, 31자 실패(메시지 "품목 이름은 30자까지 입력할 수 있어요.")', () => {
    expect(validateItemInput({ ...ok, name: 'ㄱ'.repeat(30) }).ok).toBe(true);
    const r = validateItemInput({ ...ok, name: 'ㄱ'.repeat(31) });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]).toEqual({ field: 'name', message: '품목 이름은 30자까지 입력할 수 있어요.' });
  });

  it('단위 없음·undefined: 통과, unit "" 로 저장', () => {
    const { unit: _unit, ...noUnit } = ok;
    expect(validateItemInput(noUnit)).toEqual({ ok: true, value: { ...ok, unit: '' } });
    expect(validateItemInput({ ...ok, unit: '   ' })).toEqual({ ok: true, value: { ...ok, unit: '' } });
  });

  it('단위 10자 통과, 11자 실패(메시지 "단위는 10자까지 입력할 수 있어요.")', () => {
    expect(validateItemInput({ ...ok, unit: 'a'.repeat(10) }).ok).toBe(true);
    const r = validateItemInput({ ...ok, unit: 'a'.repeat(11) });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]).toEqual({ field: 'unit', message: '단위는 10자까지 입력할 수 있어요.' });
  });

  it('수량 0·1000000 통과 (기준 재고·남은 수량 모두)', () => {
    for (const qty of [0, 1000000]) {
      expect(validateItemInput({ ...ok, baseQty: qty, currentQty: qty })).toEqual({
        ok: true,
        value: { ...ok, baseQty: qty, currentQty: qty },
      });
    }
  });

  it('기준 재고 -1·1.5·1000001·문자열·없음·NaN: 실패, 범위 메시지', () => {
    for (const baseQty of [-1, 1.5, 1000001, '20', undefined, null, Number.NaN]) {
      const r = validateItemInput({ ...ok, baseQty });
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.errors[0]).toEqual({ field: 'baseQty', message: BASE_RANGE });
    }
  });

  it('남은 수량 -1·1.5·1000001·문자열·없음·NaN: 실패, 범위 메시지', () => {
    for (const currentQty of [-1, 1.5, 1000001, '9', undefined, null, Number.NaN]) {
      const r = validateItemInput({ ...ok, currentQty });
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.errors[0]).toEqual({ field: 'currentQty', message: CURRENT_RANGE });
    }
  });

  it('name 이 문자열 아님 / input 이 객체 아님 → 실패', () => {
    for (const input of [{ ...ok, name: 123 }, null, undefined, 'x']) {
      expect(validateItemInput(input).ok).toBe(false);
    }
  });
});
