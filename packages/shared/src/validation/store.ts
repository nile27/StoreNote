import type { ValidationResult } from './result.js';

const MAX_LENGTH = 30;

// 매장 입력 검사. 서버(400)와 화면(저장 잠금)이 같이 사용
export function validateStoreInput(
  input: unknown,
): ValidationResult<{ name: string; category: string | null }> {
  const raw = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;

  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (name.length === 0) {
    return { ok: false, errors: [{ field: 'name', message: '매장 이름을 입력해 주세요.' }] };
  }
  if (name.length > MAX_LENGTH) {
    return { ok: false, errors: [{ field: 'name', message: '매장 이름은 30자까지 입력할 수 있어요.' }] };
  }

  const category = typeof raw.category === 'string' ? raw.category.trim() : '';
  if (category.length > MAX_LENGTH) {
    return { ok: false, errors: [{ field: 'category', message: '업종은 30자까지 입력할 수 있어요.' }] };
  }

  return { ok: true, value: { name, category: category || null } };
}
