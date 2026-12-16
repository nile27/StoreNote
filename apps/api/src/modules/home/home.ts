// 홈 요약 순수 함수

import { shiftMonth } from '../finance/month.js';

// 이번 달 포함 최근 6개월, 오래된 달 → 이번 달
export function recentMonths(thisMonth: string): string[] {
  return [-5, -4, -3, -2, -1, 0].map((n) => shiftMonth(thisMonth, n));
}

// |net| ÷ 6개월 중 가장 큰 |net|. 최대가 0 이면 모두 0. 반올림 안 함
export function barRatios(nets: number[]): number[] {
  const max = Math.max(0, ...nets.map(Math.abs));
  return nets.map((n) => (max > 0 ? Math.abs(n) / max : 0));
}
