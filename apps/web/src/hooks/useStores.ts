import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { StoreInput } from '@gagenote/shared'
import { createStore, deleteStore, getStore, getStores, updateStore } from '../api/stores.api'

// 매장 목록 ['stores'], 매장 하나 ['stores', storeId]
export function useStores() {
  return useQuery({ queryKey: ['stores'], queryFn: getStores })
}

export function useStore(storeId: string) {
  return useQuery({ queryKey: ['stores', storeId], queryFn: () => getStore(storeId), retry: false })
}

export function useCreateStore() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: StoreInput) => createStore(input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['stores'] }),
  })
}

// ['stores'] 를 invalidate 하면 ['stores', storeId] 도 함께 갱신됨
export function useUpdateStore(storeId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: StoreInput) => updateStore(storeId, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['stores'] }),
  })
}

export function useDeleteStore(storeId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => deleteStore(storeId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['stores'] }),
  })
}
