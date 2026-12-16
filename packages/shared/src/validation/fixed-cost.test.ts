// validateFixedCostInput 단위 테스트 (명세 06-2 성공 기준 6)
import { describe, expect, it } from 'vitest';
import { validateFixedCostInput } from './fixed-cost.js';

const NAME_EMPTY = '항목 이름을 입력해야 저장할 수 있어요';
const NAME_LONG = '항목 이름은 30자까지 입력할 수 있어요.';
const AMOUNT_RANGE = '금액은 0에서 100,000,000원 사이로 입력해 주세요.';
const CYCLE_MESSAGE = '주기를 골라 주세요.';
const DUE_MESSAGE = '발생일을 골라 주세요.';

const monthly = { name: '월세', amount: 2200000, cycle: 'MONTHLY', dueDay: 25 };
const weekly = { name: '발주', amount: 300000, cycle: 'WEEKLY', dueDay: 1 };
const daily = { name: '배달 대행', amount: 35000, cycle: 'DAILY', dueDay: null };

const messages = (r: { ok: boolean; errors?: { message: string }[] }) => (r.errors ?? []).map((e) => e.message);

describe('validateFixedCostInput', () => {
  it('6: 정상 입력(월·주·일) 통과, 값 그대로 반환', () => {
    for (const input of [monthly, weekly, daily]) {
      expect(validateFixedCostInput(input)).toEqual({ ok: true, value: input });
    }
  });

  it('6: 이름 앞뒤 공백 제거', () => {
    expect(validateFixedCostInput({ ...monthly, name: '  월세 ' })).toEqual({ ok: true, value: monthly });
  });

  it('6: 이름 공백만·빈 값 실패, 메시지 "항목 이름을 입력해야 저장할 수 있어요"', () => {
    for (const name of ['', '   ']) {
      const r = validateFixedCostInput({ ...monthly, name });
      expect(r.ok).toBe(false);
      expect(messages(r)).toContain(NAME_EMPTY);
    }
  });

  it('6: 이름 30자 통과, 31자 실패', () => {
    expect(validateFixedCostInput({ ...monthly, name: 'ㄱ'.repeat(30) }).ok).toBe(true);
    const r = validateFixedCostInput({ ...monthly, name: 'ㄱ'.repeat(31) });
    expect(r.ok).toBe(false);
    expect(messages(r)).toContain(NAME_LONG);
  });

  it('6: 금액 −1·1.5·100,000,001·문자열 실패, 범위 메시지', () => {
    for (const amount of [-1, 1.5, 100_000_001, '1000', undefined, null]) {
      const r = validateFixedCostInput({ ...monthly, amount });
      expect(r.ok).toBe(false);
      expect(messages(r)).toContain(AMOUNT_RANGE);
    }
  });

  it('6: 금액 0·100,000,000 통과', () => {
    for (const amount of [0, 100_000_000]) {
      expect(validateFixedCostInput({ ...monthly, amount }).ok).toBe(true);
    }
  });

  it('6: cycle "YEARLY"·없음 실패, "주기를 골라 주세요."', () => {
    for (const cycle of ['YEARLY', '', undefined, 'monthly']) {
      const r = validateFixedCostInput({ ...monthly, cycle });
      expect(r.ok).toBe(false);
      expect(messages(r)).toContain(CYCLE_MESSAGE);
    }
  });

  it('6: MONTHLY dueDay 1·31 통과, 0·32·null·1.5 실패, "발생일을 골라 주세요."', () => {
    for (const dueDay of [1, 31]) expect(validateFixedCostInput({ ...monthly, dueDay }).ok).toBe(true);
    for (const dueDay of [0, 32, null, 1.5, '5', undefined]) {
      const r = validateFixedCostInput({ ...monthly, dueDay });
      expect(r.ok).toBe(false);
      expect(messages(r)).toContain(DUE_MESSAGE);
    }
  });

  it('6: WEEKLY dueDay 0·6 통과, 7·−1·null 실패', () => {
    for (const dueDay of [0, 6]) expect(validateFixedCostInput({ ...weekly, dueDay }).ok).toBe(true);
    for (const dueDay of [7, -1, null]) {
      const r = validateFixedCostInput({ ...weekly, dueDay });
      expect(r.ok).toBe(false);
      expect(messages(r)).toContain(DUE_MESSAGE);
    }
  });

  it('6: DAILY dueDay null 통과, 3 실패', () => {
    expect(validateFixedCostInput({ ...daily, dueDay: null }).ok).toBe(true);
    const r = validateFixedCostInput({ ...daily, dueDay: 3 });
    expect(r.ok).toBe(false);
    expect(messages(r)).toContain(DUE_MESSAGE);
  });

  it('6: input 이 객체 아님 → 실패', () => {
    for (const input of [null, undefined, 'x']) {
      expect(validateFixedCostInput(input).ok).toBe(false);
    }
  });
});
