import type { ApiError } from '@gagenote/shared'

// 서버 호출 공통 함수. 실패 시 { code, message } 형식의 오류 throw
export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  // 네트워크 실패 시 fetch 의 영어 오류 대신 안내 문구
  const res = await fetch(`/api${path}`, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...init?.headers },
    ...init,
  }).catch(() => {
    throw { code: 'NETWORK_ERROR', message: '잠시 후 다시 시도해 주세요.' } satisfies ApiError
  })
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as ApiError | null
    throw body ?? { code: 'UNKNOWN', message: `HTTP ${res.status}` }
  }
  if (res.status === 204) return undefined as T
  return (await res.json()) as T
}
