import { useQuery } from '@tanstack/react-query'
import { getMe } from '../api/auth.api'

// 로그인한 사장님 조회. 401 은 재시도하지 않음
export function useMe() {
  return useQuery({ queryKey: ['me'], queryFn: getMe, retry: false })
}
