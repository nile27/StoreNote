// 입력 검사 결과. 서버(400 VALIDATION_FAILED)와 화면(저장 잠금)이 같이 사용
export type ValidationError = { field: string; message: string };

export type ValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; errors: ValidationError[] };
