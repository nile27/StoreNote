import { useQuery } from '@tanstack/react-query'
import { getHome } from '../api/home.api'

// 홈 요약 ['stores', storeId, 'home']. 매장 접두 invalidate 로 함께 갱신
export const homeKey = (storeId: string) => ['stores', storeId, 'home'] as const

export function useHome(storeId: string) {
  return useQuery({ queryKey: homeKey(storeId), queryFn: () => getHome(storeId) })
}
