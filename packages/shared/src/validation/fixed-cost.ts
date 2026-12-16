import type { CostCycle, FixedCostInput } from '../types/fixed-cost.js';
import type { ValidationError, ValidationResult } from './result.js';

const MAX_NAME_LENGTH = 30;
const MAX_AMOUNT = 100_000_000;
const CYCLES: readonly string[] = ['MONTHLY', 'WEEKLY', 'DAILY'];

const isIntIn = (v: unknown, min: number, max: number): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;

// 고정비 입력 검사. 서버(400)와 화면(저장 잠금)이 같이 사용
export function validateFixedCostInput(input: unknown): ValidationResult<FixedCostInput> {
  const raw = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const errors: ValidationError[] = [];

  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (name.length === 0) errors.push({ field: 'name', message: '항목 이름을 입력해야 저장할 수 있어요' });
  else if (name.length > MAX_NAME_LENGTH) {
    errors.push({ field: 'name', message: '항목 이름은 30자까지 입력할 수 있어요.' });
  }

  if (!isIntIn(raw.amount, 0, MAX_AMOUNT)) {
    errors.push({ field: 'amount', message: '금액은 0에서 100,000,000원 사이로 입력해 주세요.' });
  }

  const cycle = raw.cycle;
  const dueDay = raw.dueDay;
  if (typeof cycle !== 'string' || !CYCLES.includes(cycle)) {
    errors.push({ field: 'cycle', message: '주기를 골라 주세요.' });
  } else {
    const ok =
      cycle === 'MONTHLY' ? isIntIn(dueDay, 1, 31) : cycle === 'WEEKLY' ? isIntIn(dueDay, 0, 6) : dueDay === null;
    if (!ok) errors.push({ field: 'dueDay', message: '발생일을 골라 주세요.' });
  }

  if (errors.length > 0) return { ok: false, errors };
  return {
    ok: true,
    value: { name, amount: raw.amount as number, cycle: cycle as CostCycle, dueDay: dueDay as number | null },
  };
}
