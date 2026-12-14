import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ItemInput, ItemUpdateInput } from '@gagenote/shared'
import { createItem, deleteItem, getItems, updateItem } from '../api/items.api'

// 품목 목록 ['stores', storeId, 'items']
export function useItems(storeId: string) {
  return useQuery({ queryKey: ['stores', storeId, 'items'], queryFn: () => getItems(storeId) })
}

export function useCreateItem(storeId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: ItemInput) => createItem(storeId, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['stores', storeId] }),
  })
}

export function useUpdateItem(storeId: string, itemId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: ItemUpdateInput) => updateItem(storeId, itemId, input),
    // 409 여도 최신 목록으로 다시 불러옴
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['stores', storeId] }),
  })
}

export function useDeleteItem(storeId: string, itemId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => deleteItem(storeId, itemId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['stores', storeId] }),
  })
}
