import type { ItemInput } from '../types/item.js';
import type { ValidationResult } from './result.js';

const MAX_NAME_LENGTH = 30;
const MAX_UNIT_LENGTH = 10;
const MAX_QTY = 1_000_000;

const isQty = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= MAX_QTY;

// 품목 입력 검사. 서버(400)와 화면(저장 잠금)이 같이 사용
export function validateItemInput(input: unknown): ValidationResult<ItemInput> {
  const raw = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;

  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (name.length === 0) {
    return { ok: false, errors: [{ field: 'name', message: '품목 이름을 입력해 주세요.' }] };
  }
  if (name.length > MAX_NAME_LENGTH) {
    return { ok: false, errors: [{ field: 'name', message: '품목 이름은 30자까지 입력할 수 있어요.' }] };
  }

  if (raw.unit !== undefined && raw.unit !== null && typeof raw.unit !== 'string') {
    return { ok: false, errors: [{ field: 'unit', message: '단위는 10자까지 입력할 수 있어요.' }] };
  }
  const unit = typeof raw.unit === 'string' ? raw.unit.trim() : '';
  if (unit.length > MAX_UNIT_LENGTH) {
    return { ok: false, errors: [{ field: 'unit', message: '단위는 10자까지 입력할 수 있어요.' }] };
  }

  if (!isQty(raw.baseQty)) {
    return {
      ok: false,
      errors: [{ field: 'baseQty', message: '기준 재고는 0에서 1,000,000 사이로 입력해 주세요.' }],
    };
  }
  if (!isQty(raw.currentQty)) {
    return {
      ok: false,
      errors: [{ field: 'currentQty', message: '남은 수량은 0에서 1,000,000 사이로 입력해 주세요.' }],
    };
  }

  return { ok: true, value: { name, unit, baseQty: raw.baseQty, currentQty: raw.currentQty } };
}
