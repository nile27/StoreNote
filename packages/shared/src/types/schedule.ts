// 스케줄표 대시보드, 하루 스케줄 응답 타입 (REQ-SCH-04-01~04). 금액·시간·인원은 서버 계산 값
import type { WorkChangeItem } from './work-change.js'

// 직원별 이번 달 급여 한 줄
export type LaborStaffResult = {
  staffId: string
  name: string
  hourlyWage: number
  workDays: number
  scheduledMinutes: number
  changeMinutes: number
  totalMinutes: number
  pay: number
}

export type LaborTotal = {
  scheduledMinutes: number
  changeMinutes: number
  totalMinutes: number
  pay: number
}

// 이번 주 요일 카드 한 칸
export type ScheduleWeekCard = {
  date: string
  staffNames: string[]
  workerCount: number
  noteCount: number
}

export type ScheduleDashboard = {
  today: string
  weekLaborCost: number
  monthLaborCost: number
  monthMinutes: number
  week: ScheduleWeekCard[]
  payroll: { month: string; staff: LaborStaffResult[]; total: LaborTotal }
}

export type ScheduleDayWorker = {
  staffId: string
  name: string
  shifts: { startMinute: number; endMinute: number }[]
  isAbsent: boolean
}

export type ScheduleDay = {
  date: string
  workers: ScheduleDayWorker[]
  notes: WorkChangeItem[]
}
