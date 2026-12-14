import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { WorkChangeInput, WorkChangeUpdateInput } from '@gagenote/shared'
import { createWorkChange, deleteWorkChange, getWorkChanges, updateWorkChange } from '../api/work-changes.api'

// 월별 기록 ['stores', storeId, 'work-changes', month]
export function useWorkChanges(storeId: string, month: string) {
  return useQuery({
    queryKey: ['stores', storeId, 'work-changes', month],
    queryFn: () => getWorkChanges(storeId, month),
  })
}

// 성공 시 매장 접두 전체 갱신 (대시보드 반영)
function useRefreshWorkChanges(storeId: string) {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: ['stores', storeId] })
}

export function useCreateWorkChange(storeId: string) {
  const refresh = useRefreshWorkChanges(storeId)
  return useMutation({ mutationFn: (input: WorkChangeInput) => createWorkChange(storeId, input), onSuccess: refresh })
}

export function useUpdateWorkChange(storeId: string, id: string) {
  const refresh = useRefreshWorkChanges(storeId)
  return useMutation({
    mutationFn: (input: WorkChangeUpdateInput) => updateWorkChange(storeId, id, input),
    onSuccess: refresh,
  })
}

export function useDeleteWorkChange(storeId: string, id: string) {
  const refresh = useRefreshWorkChanges(storeId)
  return useMutation({ mutationFn: () => deleteWorkChange(storeId, id), onSuccess: refresh })
}
