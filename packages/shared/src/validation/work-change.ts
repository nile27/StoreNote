import type { WorkChangeInput } from '../types/work-change.js';
import type { ValidationError, ValidationResult } from './result.js';
import { isRealDate } from './shift.js';

const MAX_DELTA = 1440;
const STEP_MINUTES = 30;
const MEMO_MAX = 100;

const isDelta = (v: unknown): v is number =>
  typeof v === 'number' &&
  Number.isInteger(v) &&
  v !== 0 &&
  v >= -MAX_DELTA &&
  v <= MAX_DELTA &&
  v % STEP_MINUTES === 0;

// 추가·변경 근무 입력 검사. 결근이면 minutesDelta 무시하고 0. 서버(400)와 화면(저장 잠금)이 같이 사용
export function validateWorkChangeInput(input: unknown): ValidationResult<WorkChangeInput> {
  const raw = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const errors: ValidationError[] = [];

  const staffId = typeof raw.staffId === 'string' ? raw.staffId : '';
  if (staffId.length === 0) errors.push({ field: 'staffId', message: '직원을 골라 주세요.' });

  const workDate = raw.workDate;
  if (!isRealDate(workDate)) errors.push({ field: 'workDate', message: '날짜를 골라 주세요.' });

  const isAbsence = raw.isAbsence === true;
  if (!isAbsence && !isDelta(raw.minutesDelta)) {
    errors.push({ field: 'minutesDelta', message: '변경 시간은 30분 단위로 정해 주세요.' });
  }

  const memo = typeof raw.memo === 'string' ? raw.memo.trim() : '';
  if (memo.length > MEMO_MAX) errors.push({ field: 'memo', message: '메모는 100자까지 쓸 수 있어요.' });

  if (errors.length > 0) return { ok: false, errors };
  return {
    ok: true,
    value: {
      staffId,
      workDate: workDate as string,
      minutesDelta: isAbsence ? 0 : (raw.minutesDelta as number),
      isAbsence,
      memo: memo.length > 0 ? memo : null,
    },
  };
}
