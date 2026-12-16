import type { DaySummary } from '@gagenote/shared';

const sum = (amounts: number[]) => amounts.reduce((a, b) => a + b, 0);

// 그날 합계. 지출은 기타 지출만 (고정비·인건비는 6-2 에서 추가). net 은 음수 가능
export function daySummary(saleAmounts: number[], expenseAmounts: number[]): DaySummary {
  const salesTotal = sum(saleAmounts);
  const expenseTotal = sum(expenseAmounts);
  return { salesTotal, expenseTotal, net: salesTotal - expenseTotal };
}
