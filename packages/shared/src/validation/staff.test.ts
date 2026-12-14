// validateStaffInput 단위 테스트 (명세 03-1 성공 기준 8)
import { describe, expect, it } from 'vitest';
import { validateStaffInput } from './staff.js';

const WAGE_REQUIRED = '시급을 입력해 주세요.';
const WAGE_RANGE = '시급은 1원에서 1,000,000원 사이로 입력해 주세요.';

describe('validateStaffInput', () => {
  it('정상 입력: ok, name·hourlyWage 반환', () => {
    expect(validateStaffInput({ name: '김민지', hourlyWage: 10500 })).toEqual({
      ok: true,
      value: { name: '김민지', hourlyWage: 10500 },
    });
  });

  it('이름 앞뒤 공백 제거', () => {
    expect(validateStaffInput({ name: '  김민지 ', hourlyWage: 10500 })).toEqual({
      ok: true,
      value: { name: '김민지', hourlyWage: 10500 },
    });
  });

  it('빈 이름·공백 이름: 실패, 메시지 "직원 이름을 입력해 주세요."', () => {
    for (const name of ['', '   ']) {
      const r = validateStaffInput({ name, hourlyWage: 10000 });
      expect(r.ok).toBe(false);
      if (!r.ok) {
        expect(r.errors[0]).toEqual({ field: 'name', message: '직원 이름을 입력해 주세요.' });
      }
    }
  });

  it('이름 30자 통과, 31자 실패(메시지 "직원 이름은 30자까지 입력할 수 있어요.")', () => {
    expect(validateStaffInput({ name: 'ㄱ'.repeat(30), hourlyWage: 10000 }).ok).toBe(true);
    const r = validateStaffInput({ name: 'ㄱ'.repeat(31), hourlyWage: 10000 });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors[0]).toEqual({ field: 'name', message: '직원 이름은 30자까지 입력할 수 있어요.' });
    }
  });

  it('시급 1·1000000 통과', () => {
    for (const hourlyWage of [1, 1000000]) {
      expect(validateStaffInput({ name: '김민지', hourlyWage })).toEqual({
        ok: true,
        value: { name: '김민지', hourlyWage },
      });
    }
  });

  it('시급 0·1000001·10.5·음수: 실패, 범위 메시지', () => {
    for (const hourlyWage of [0, 1000001, 10.5, -1]) {
      const r = validateStaffInput({ name: '김민지', hourlyWage });
      expect(r.ok).toBe(false);
      if (!r.ok) {
        expect(r.errors[0]).toEqual({ field: 'hourlyWage', message: WAGE_RANGE });
      }
    }
  });

  it('시급 문자열·없음·null·NaN: 실패, 메시지 "시급을 입력해 주세요."', () => {
    const inputs = [
      { name: '김민지', hourlyWage: '10500' },
      { name: '김민지' },
      { name: '김민지', hourlyWage: null },
      { name: '김민지', hourlyWage: Number.NaN },
    ];
    for (const input of inputs) {
      const r = validateStaffInput(input);
      expect(r.ok).toBe(false);
      if (!r.ok) {
        expect(r.errors[0]).toEqual({ field: 'hourlyWage', message: WAGE_REQUIRED });
      }
    }
  });

  it('name 이 문자열 아님 / input 이 객체 아님 → 실패', () => {
    for (const input of [{ name: 123, hourlyWage: 10000 }, { hourlyWage: 10000 }, null, undefined, 'x']) {
      expect(validateStaffInput(input).ok).toBe(false);
    }
  });
});
