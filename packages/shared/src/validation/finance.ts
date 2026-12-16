import type { ExpenseInput, SaleInput } from '../types/finance.js';
import type { ValidationError, ValidationResult } from './result.js';
import { isRealDate } from './shift.js';

const MAX_NAME_LENGTH = 30;
const MAX_AMOUNT = 100_000_000;

const asRecord = (input: unknown) => (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;

// 이름·금액 검사 공통. 오류는 errors 에 쌓고 정리된 값을 반환
function checkNameAndAmount(
  raw: Record<string, unknown>,
  nameField: string,
  errors: ValidationError[],
): { name: string; amount: number } {
  const name = typeof raw[nameField] === 'string' ? raw[nameField].trim() : '';
  if (name.length === 0) errors.push({ field: nameField, message: '이름을 입력해야 저장할 수 있어요' });
  else if (name.length > MAX_NAME_LENGTH) {
    errors.push({ field: nameField, message: '이름은 30자까지 입력할 수 있어요.' });
  }
  const amount = raw.amount;
  if (typeof amount !== 'number' || !Number.isInteger(amount) || amount < 0 || amount > MAX_AMOUNT) {
    errors.push({ field: 'amount', message: '금액은 0에서 100,000,000원 사이로 입력해 주세요.' });
  }
  return { name, amount: amount as number };
}

function checkDate(raw: Record<string, unknown>, field: string, errors: ValidationError[]): string {
  const date = raw[field];
  if (!isRealDate(date)) errors.push({ field, message: '날짜를 골라 주세요.' });
  return date as string;
}

// 매출 입력 검사. 서버(400)와 화면(저장 잠금)이 같이 사용
export function validateSaleInput(input: unknown): ValidationResult<SaleInput> {
  const raw = asRecord(input);
  const errors: ValidationError[] = [];
  const saleDate = checkDate(raw, 'saleDate', errors);
  const { name, amount } = checkNameAndAmount(raw, 'channelName', errors);
  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, value: { saleDate, channelName: name, amount } };
}

// 매출 수정용: 날짜 없이 이름·금액만
export function validateSaleUpdateInput(input: unknown): ValidationResult<{ channelName: string; amount: number }> {
  const errors: ValidationError[] = [];
  const { name, amount } = checkNameAndAmount(asRecord(input), 'channelName', errors);
  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, value: { channelName: name, amount } };
}

// 기타 지출 입력 검사
export function validateExpenseInput(input: unknown): ValidationResult<ExpenseInput> {
  const raw = asRecord(input);
  const errors: ValidationError[] = [];
  const expenseDate = checkDate(raw, 'expenseDate', errors);
  const { name, amount } = checkNameAndAmount(raw, 'name', errors);
  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, value: { expenseDate, name, amount } };
}

// 기타 지출 수정용: 날짜 없이 이름·금액만
export function validateExpenseUpdateInput(input: unknown): ValidationResult<{ name: string; amount: number }> {
  const errors: ValidationError[] = [];
  const { name, amount } = checkNameAndAmount(asRecord(input), 'name', errors);
  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, value: { name, amount } };
}
