// 홈 요약 순수 함수

import { shiftMonth } from '../finance/month.js';

// 이번 달 포함 최근 6개월, 오래된 달 → 이번 달
export function recentMonths(thisMonth: string): string[] {
  return [-5, -4, -3, -2, -1, 0].map((n) => shiftMonth(thisMonth, n));
}

// max(net, 0) ÷ 가장 큰 양수 net. 양수가 없으면 모두 0. 반올림 안 함
export function barRatios(nets: number[]): number[] {
  const max = Math.max(0, ...nets);
  return nets.map((n) => (max > 0 ? Math.max(n, 0) / max : 0));
}
