import type { ValidationResult } from './result.js';

const MAX_NAME_LENGTH = 30;
const MIN_WAGE = 1;
const MAX_WAGE = 1_000_000;

// 직원 입력 검사. 서버(400)와 화면(저장 잠금)이 같이 사용
export function validateStaffInput(input: unknown): ValidationResult<{ name: string; hourlyWage: number }> {
  const raw = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;

  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (name.length === 0) {
    return { ok: false, errors: [{ field: 'name', message: '직원 이름을 입력해 주세요.' }] };
  }
  if (name.length > MAX_NAME_LENGTH) {
    return { ok: false, errors: [{ field: 'name', message: '직원 이름은 30자까지 입력할 수 있어요.' }] };
  }

  const wage = raw.hourlyWage;
  if (typeof wage !== 'number' || Number.isNaN(wage)) {
    return { ok: false, errors: [{ field: 'hourlyWage', message: '시급을 입력해 주세요.' }] };
  }
  if (!Number.isInteger(wage) || wage < MIN_WAGE || wage > MAX_WAGE) {
    return {
      ok: false,
      errors: [{ field: 'hourlyWage', message: '시급은 1원에서 1,000,000원 사이로 입력해 주세요.' }],
    };
  }

  return { ok: true, value: { name, hourlyWage: wage } };
}
