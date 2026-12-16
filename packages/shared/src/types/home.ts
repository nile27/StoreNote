// 홈 요약 응답 타입 (REQ-HOM-01-01). 금액·비율·개수는 서버 계산
import type { ScheduleItem } from './schedule.js';

export type HomeMonthBar = {
  // "YYYY-MM"
  month: string;
  // "7월"
  label: string;
  net: number;
  // max(net, 0) ÷ 6개월 중 가장 큰 양수 net. 없으면 0
  barRatio: number;
};

export type HomeSummary = {
  // 오늘 YYYY-MM-DD
  date: string;
  thisMonth: { net: number; salesTotal: number; expenseTotal: number };
  // 6개, 오래된 달 → 이번 달
  months: HomeMonthBar[];
  today: { net: number };
  purchase: { count: number; items: { id: string; name: string; unit: string; needQty: number }[] };
  todayWorkers: { staffId: string; name: string; shifts: { startMinute: number; endMinute: number }[] }[];
  // 최대 3개
  upcoming: ScheduleItem[];
};
