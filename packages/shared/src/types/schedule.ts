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

// 일정(캘린더) 요청·응답 타입 (REQ-CAL-01). 회차·묶음·개수는 서버 계산
export type RepeatRule = 'ONCE' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';

export type ScheduleInput = { title: string; startDate: string; repeat: RepeatRule };

export type ScheduleUpdateInput = ScheduleInput & { version: number };

// 수정·추가 응답
export type ScheduleRow = { id: string; title: string; startDate: string; repeat: RepeatRule; version: number };

// 다가오는 일정 한 줄. date = 그 회차 날짜
export type ScheduleItem = {
  id: string;
  title: string;
  repeat: RepeatRule;
  startDate: string;
  date: string;
  done: boolean;
  version: number;
};

export type ScheduleList = {
  counts: { today: number; thisWeek: number };
  today: ScheduleItem[];
  thisWeek: ScheduleItem[];
  later: ScheduleItem[];
  hasAny: boolean;
};
