import type { Me } from '@gagenote/shared'
import { request } from './client'

export function getMe() {
  return request<Me>('/me')
}

export function logout() {
  return request<{ ok: boolean }>('/auth/logout', { method: 'POST' })
}

export function testLogin() {
  return request<Me>('/auth/test-login', { method: 'POST' })
}
