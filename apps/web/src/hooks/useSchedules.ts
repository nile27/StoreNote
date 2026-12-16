import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ScheduleInput } from '@gagenote/shared'
import {
  createSchedule,
  deleteSchedule,
  getSchedules,
  setScheduleDone,
  updateSchedule,
} from '../api/schedules.api'

// 일정 목록 ['stores', storeId, 'schedules']
export const schedulesKey = (storeId: string) => ['stores', storeId, 'schedules'] as const

export function useSchedules(storeId: string) {
  return useQuery({ queryKey: schedulesKey(storeId), queryFn: () => getSchedules(storeId) })
}

export function useCreateSchedule(storeId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: ScheduleInput) => createSchedule(storeId, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['stores', storeId] }),
  })
}

export function useUpdateSchedule(storeId: string, id: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ input, version }: { input: ScheduleInput; version: number }) =>
      updateSchedule(storeId, id, input, version),
    // 409 여도 최신 목록으로 다시 불러옴
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['stores', storeId] }),
  })
}

export function useDeleteSchedule(storeId: string, id: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => deleteSchedule(storeId, id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['stores', storeId] }),
  })
}

export function useSetScheduleDone(storeId: string, id: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ date, done }: { date: string; done: boolean }) => setScheduleDone(storeId, id, date, done),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['stores', storeId] }),
  })
}
