// validateStoreInput 단위 테스트 (명세 02-3 성공 기준 9)
import { describe, expect, it } from 'vitest';
import { validateStoreInput } from './store.js';

describe('validateStoreInput', () => {
  it('정상 입력: ok, name·category 반환', () => {
    expect(validateStoreInput({ name: '하루국밥 연남점', category: '음식점' })).toEqual({
      ok: true,
      value: { name: '하루국밥 연남점', category: '음식점' },
    });
  });

  it('앞뒤 공백 제거: name·category', () => {
    expect(validateStoreInput({ name: '  하루국밥 ', category: '  카페 ' })).toEqual({
      ok: true,
      value: { name: '하루국밥', category: '카페' },
    });
  });

  it('빈 이름·공백 이름: 실패, 메시지 "매장 이름을 입력해 주세요."', () => {
    for (const name of ['', '   ']) {
      const r = validateStoreInput({ name });
      expect(r.ok).toBe(false);
      if (!r.ok) {
        expect(r.errors[0]).toEqual({ field: 'name', message: '매장 이름을 입력해 주세요.' });
      }
    }
  });

  it('이름 30자 통과, 31자 실패(메시지 "매장 이름은 30자까지 입력할 수 있어요.")', () => {
    expect(validateStoreInput({ name: 'ㄱ'.repeat(30) }).ok).toBe(true);
    const r = validateStoreInput({ name: 'ㄱ'.repeat(31) });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors[0]).toEqual({ field: 'name', message: '매장 이름은 30자까지 입력할 수 있어요.' });
    }
  });

  it('category 없음·빈 문자열·공백 → null', () => {
    for (const input of [{ name: '매장' }, { name: '매장', category: '' }, { name: '매장', category: '   ' }]) {
      expect(validateStoreInput(input)).toEqual({ ok: true, value: { name: '매장', category: null } });
    }
  });

  it('category 30자 통과, 31자 실패(메시지 "업종은 30자까지 입력할 수 있어요.")', () => {
    expect(validateStoreInput({ name: '매장', category: 'ㄱ'.repeat(30) }).ok).toBe(true);
    const r = validateStoreInput({ name: '매장', category: 'ㄱ'.repeat(31) });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors[0]).toEqual({ field: 'category', message: '업종은 30자까지 입력할 수 있어요.' });
    }
  });

  it('name 이 문자열 아님(숫자, null, 없음) / input 이 객체 아님 → 실패', () => {
    for (const input of [{ name: 123 }, { name: null }, {}, null, undefined, 'x']) {
      expect(validateStoreInput(input).ok).toBe(false);
    }
  });
});
