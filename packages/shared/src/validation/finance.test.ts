// validateSaleInput·validateExpenseInput 단위 테스트 (명세 06-1 성공 기준 2)
import { describe, expect, it } from 'vitest';
import { validateExpenseInput, validateSaleInput } from './finance.js';

const NAME_EMPTY = '이름을 입력해야 저장할 수 있어요';
const NAME_LONG = '이름은 30자까지 입력할 수 있어요.';
const AMOUNT_RANGE = '금액은 0에서 100,000,000원 사이로 입력해 주세요.';
const DATE_MESSAGE = '날짜를 골라 주세요.';

const sale = { saleDate: '2026-12-10', channelName: '배민', amount: 289000 };
const expense = { expenseDate: '2026-12-10', name: '포장재', amount: 9000 };

const messages = (r: { ok: boolean; errors?: { message: string }[] }) => (r.errors ?? []).map((e) => e.message);

describe('validateSaleInput', () => {
  it('2: 정상 입력 통과, 값 그대로 반환', () => {
    expect(validateSaleInput(sale)).toEqual({ ok: true, value: sale });
  });

  it('2: 이름 앞뒤 공백 제거', () => {
    expect(validateSaleInput({ ...sale, channelName: '  배민 ' })).toEqual({ ok: true, value: sale });
  });

  it('2: 이름 공백만·빈 값 실패, 메시지 "이름을 입력해야 저장할 수 있어요"', () => {
    for (const channelName of ['', '   ']) {
      const r = validateSaleInput({ ...sale, channelName });
      expect(r.ok).toBe(false);
      expect(messages(r)).toContain(NAME_EMPTY);
    }
  });

  it('2: 이름 30자 통과, 31자 실패', () => {
    expect(validateSaleInput({ ...sale, channelName: 'ㄱ'.repeat(30) }).ok).toBe(true);
    const r = validateSaleInput({ ...sale, channelName: 'ㄱ'.repeat(31) });
    expect(r.ok).toBe(false);
    expect(messages(r)).toContain(NAME_LONG);
  });

  it('2: 금액 −1·1.5·100,000,001·문자열 실패, 범위 메시지', () => {
    for (const amount of [-1, 1.5, 100_000_001, '1000', undefined, null, Number.NaN]) {
      const r = validateSaleInput({ ...sale, amount });
      expect(r.ok).toBe(false);
      expect(messages(r)).toContain(AMOUNT_RANGE);
    }
  });

  it('2: 금액 0·100,000,000 통과', () => {
    for (const amount of [0, 100_000_000]) {
      expect(validateSaleInput({ ...sale, amount })).toEqual({ ok: true, value: { ...sale, amount } });
    }
  });

  it('2: 날짜 "2026-02-30"·형식 틀림·없음 실패, "날짜를 골라 주세요."', () => {
    for (const saleDate of ['2026-02-30', '2026-13-01', 'abc', '', undefined]) {
      const r = validateSaleInput({ ...sale, saleDate });
      expect(r.ok).toBe(false);
      expect(messages(r)).toContain(DATE_MESSAGE);
    }
  });

  it('2: input 이 객체 아님 → 실패', () => {
    for (const input of [null, undefined, 'x']) {
      expect(validateSaleInput(input).ok).toBe(false);
    }
  });
});

describe('validateExpenseInput', () => {
  it('2: 정상 입력 통과, 이름 공백 제거', () => {
    expect(validateExpenseInput(expense)).toEqual({ ok: true, value: expense });
    expect(validateExpenseInput({ ...expense, name: ' 포장재  ' })).toEqual({ ok: true, value: expense });
  });

  it('2: 이름 공백만 실패, 31자 실패, 30자 통과', () => {
    const empty = validateExpenseInput({ ...expense, name: '   ' });
    expect(empty.ok).toBe(false);
    expect(messages(empty)).toContain(NAME_EMPTY);
    const long = validateExpenseInput({ ...expense, name: 'ㄱ'.repeat(31) });
    expect(long.ok).toBe(false);
    expect(messages(long)).toContain(NAME_LONG);
    expect(validateExpenseInput({ ...expense, name: 'ㄱ'.repeat(30) }).ok).toBe(true);
  });

  it('2: 금액 −1·1.5·100,000,001·문자열 실패, 0 통과', () => {
    for (const amount of [-1, 1.5, 100_000_001, '1000']) {
      const r = validateExpenseInput({ ...expense, amount });
      expect(r.ok).toBe(false);
      expect(messages(r)).toContain(AMOUNT_RANGE);
    }
    expect(validateExpenseInput({ ...expense, amount: 0 }).ok).toBe(true);
  });

  it('2: 날짜 "2026-02-30" 실패', () => {
    const r = validateExpenseInput({ ...expense, expenseDate: '2026-02-30' });
    expect(r.ok).toBe(false);
    expect(messages(r)).toContain(DATE_MESSAGE);
  });
});
