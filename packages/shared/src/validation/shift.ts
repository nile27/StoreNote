import type { ShiftInput } from '../types/shift.js';
import type { ValidationError, ValidationResult } from './result.js';

const DAY_MINUTES = 1440;
const STEP_MINUTES = 30;

const isStep = (v: unknown): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= DAY_MINUTES && v % STEP_MINUTES === 0;

// "YYYY-MM-DD" 형식이면서 실제로 있는 날짜인지
export function isRealDate(v: unknown): v is string {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

// 근무 입력 검사. today 는 "YYYY-MM-DD". 서버(400)와 화면(저장 잠금)이 같이 사용
export function validateShiftInput(input: unknown, today: string): ValidationResult<ShiftInput> {
  const raw = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const errors: ValidationError[] = [];

  const staffId = typeof raw.staffId === 'string' ? raw.staffId : '';
  if (staffId.length === 0) errors.push({ field: 'staffId', message: '직원을 골라 주세요.' });

  const list = Array.isArray(raw.weekdays) ? raw.weekdays : [];
  const weekdaysOk = list.length > 0 && list.every((w) => typeof w === 'number' && Number.isInteger(w) && w >= 0 && w <= 6);
  if (!weekdaysOk) errors.push({ field: 'weekdays', message: '요일을 하나 이상 골라 주세요.' });

  const { startMinute, endMinute } = raw;
  if (!isStep(startMinute) || !isStep(endMinute)) {
    errors.push({ field: 'startMinute', message: '시간은 30분 단위로 골라 주세요.' });
  } else if (endMinute <= startMinute) {
    errors.push({ field: 'endMinute', message: '종료 시간은 시작 시간보다 늦어야 해요.' });
  }

  const effectiveFrom = raw.effectiveFrom;
  if (!isRealDate(effectiveFrom)) {
    errors.push({ field: 'effectiveFrom', message: '적용 시작일을 골라 주세요.' });
  } else if (effectiveFrom < today) {
    errors.push({ field: 'effectiveFrom', message: '적용 시작일은 오늘부터 고를 수 있어요.' });
  }

  if (errors.length > 0) return { ok: false, errors };
  return {
    ok: true,
    value: {
      staffId,
      weekdays: [...new Set(list as number[])],
      startMinute: startMinute as number,
      endMinute: endMinute as number,
      effectiveFrom: effectiveFrom as string,
    },
  };
}
