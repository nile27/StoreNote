import type { ApiError } from '@gagenote/shared'

// 서버 호출 공통 함수. 실패 시 { code, message } 형식의 오류 throw
export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...init?.headers },
    ...init,
  })
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as ApiError | null
    throw body ?? { code: 'UNKNOWN', message: `HTTP ${res.status}` }
  }
  if (res.status === 204) return undefined as T
  return (await res.json()) as T
}
