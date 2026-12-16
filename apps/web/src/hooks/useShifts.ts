import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ShiftInput, ShiftUpdateInput } from '@gagenote/shared'
import { createShifts, deleteShift, getShifts, getWeeklySummary, updateShift } from '../api/shifts.api'

// 근무 목록 ['stores', storeId, 'shifts']
export function useShifts(storeId: string) {
  return useQuery({ queryKey: ['stores', storeId, 'shifts'], queryFn: () => getShifts(storeId) })
}

// 주간 요약 ['stores', storeId, 'shifts', 'summary']
export function useWeeklySummary(storeId: string, enabled = true) {
  return useQuery({
    queryKey: ['stores', storeId, 'shifts', 'summary'],
    queryFn: () => getWeeklySummary(storeId),
    enabled,
  })
}

// 성공 시 근무 목록과 오늘 근무 수(['stores']) 갱신
function useRefreshShifts(storeId: string) {
  const queryClient = useQueryClient()
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['stores', storeId, 'shifts'] }),
      queryClient.invalidateQueries({ queryKey: ['stores'] }),
    ])
}

export function useCreateShifts(storeId: string) {
  const refresh = useRefreshShifts(storeId)
  return useMutation({ mutationFn: (input: ShiftInput) => createShifts(storeId, input), onSuccess: refresh })
}

export function useUpdateShift(storeId: string, shiftId: string) {
  const refresh = useRefreshShifts(storeId)
  return useMutation({
    mutationFn: (input: ShiftUpdateInput) => updateShift(storeId, shiftId, input),
    onSuccess: refresh,
  })
}

export function useDeleteShift(storeId: string, shiftId: string) {
  const refresh = useRefreshShifts(storeId)
  return useMutation({ mutationFn: () => deleteShift(storeId, shiftId), onSuccess: refresh })
}
