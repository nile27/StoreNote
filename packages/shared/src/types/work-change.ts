// 추가·변경 근무, 결근 요청·응답 타입 (REQ-ATT-01-01~04). 결근은 isAbsence, minutesDelta 0
export type WorkChangeItem = {
  id: string
  staffId: string
  staffName: string
  workDate: string
  minutesDelta: number
  isAbsence: boolean
  memo: string | null
  version: number
  // 서버 계산 값: 반영 분(결근은 −그날 근무 분), 금액, 직원 현재 주 근무 분
  minutes: number
  amount: number
  staffWeeklyMinutes: number
}

// 추가 입력. 결근이면 minutesDelta 는 0
export type WorkChangeInput = {
  staffId: string
  workDate: string
  minutesDelta: number
  isAbsence: boolean
  memo: string | null
}

// 수정 입력. 결근 여부는 바꿀 수 없음, version 필요
export type WorkChangeUpdateInput = WorkChangeInput & { version: number }
