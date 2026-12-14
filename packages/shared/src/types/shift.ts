// 근무 요청·응답 타입 (REQ-SCH-01-04~05, 09). weekday 0=일~6=토, 분은 0시부터
export type ShiftItem = {
  id: string
  staffId: string
  weekday: number
  startMinute: number
  endMinute: number
  effectiveFrom: string
  version: number
}

// 추가 입력. 요일마다 한 줄 생성
export type ShiftInput = {
  staffId: string
  weekdays: number[]
  startMinute: number
  endMinute: number
  effectiveFrom: string
}

// 수정 입력. 요일 하나, 기존 줄의 version 필요
export type ShiftUpdateInput = {
  staffId: string
  weekday: number
  startMinute: number
  endMinute: number
  effectiveFrom: string
  version: number
}

// 주간 요약 (REQ-SCH-01-06~08). cells 는 [월~일][10~21시] 인원, 직원 cells 는 그 직원 근무 칸
export type WeeklySummaryStaff = {
  staffId: string
  weeklyMinutes: number
  weeklyPay: number
  cells: boolean[][]
}

export type WeeklySummary = {
  cells: number[][]
  staff: WeeklySummaryStaff[]
  totalMinutes: number
  totalPay: number
}
