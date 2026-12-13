import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { StaffInput, StaffUpdateInput } from '@gagenote/shared'
import { createStaff, deleteStaff, getStaff, updateStaff } from '../api/staff.api'

// 직원 목록 ['stores', storeId, 'staff']
export function useStaff(storeId: string) {
  return useQuery({ queryKey: ['stores', storeId, 'staff'], queryFn: () => getStaff(storeId) })
}

export function useCreateStaff(storeId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: StaffInput) => createStaff(storeId, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['stores', storeId, 'staff'] }),
  })
}

export function useUpdateStaff(storeId: string, staffId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: StaffUpdateInput) => updateStaff(storeId, staffId, input),
    // 409 여도 최신 목록으로 다시 불러옴
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['stores', storeId, 'staff'] }),
  })
}

// 삭제는 오늘 근무 수(['stores'])도 갱신
export function useDeleteStaff(storeId: string, staffId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => deleteStaff(storeId, staffId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['stores'] }),
  })
}
