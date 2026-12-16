import type { RepeatRule, ScheduleInput } from '../types/schedule.js';
import type { ValidationError, ValidationResult } from './result.js';
import { isRealDate } from './shift.js';

const MAX_TITLE_LENGTH = 30;
const MIN_YEAR = 2000;
const MAX_YEAR = 2099;
const REPEATS: readonly string[] = ['ONCE', 'WEEKLY', 'MONTHLY', 'YEARLY'];

// 일정 입력 검사. 서버(400)와 화면(저장 잠금)이 같이 사용
export function validateScheduleInput(input: unknown): ValidationResult<ScheduleInput> {
  const raw = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const errors: ValidationError[] = [];

  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  if (title.length === 0) errors.push({ field: 'title', message: '일정 이름을 입력해 주세요.' });
  else if (title.length > MAX_TITLE_LENGTH) {
    errors.push({ field: 'title', message: '일정 이름은 30자까지 입력할 수 있어요.' });
  }

  // 연도 2000~2099 만 허용
  const year = isRealDate(raw.startDate) ? Number(raw.startDate.slice(0, 4)) : 0;
  if (year < MIN_YEAR || year > MAX_YEAR) errors.push({ field: 'startDate', message: '날짜를 골라 주세요.' });

  if (typeof raw.repeat !== 'string' || !REPEATS.includes(raw.repeat)) {
    errors.push({ field: 'repeat', message: '반복을 골라 주세요.' });
  }

  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, value: { title, startDate: raw.startDate as string, repeat: raw.repeat as RepeatRule } };
}
