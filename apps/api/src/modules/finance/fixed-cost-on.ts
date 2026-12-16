type FixedCostLike = {
  amount: number;
  cycle: 'MONTHLY' | 'WEEKLY' | 'DAILY';
  dueDay: number | null;
  startOn: Date;
  endOn: Date | null;
};

const occursOn = (c: FixedCostLike, date: Date): boolean => {
  if (c.cycle === 'DAILY') return true;
  if (c.cycle === 'WEEKLY') return date.getUTCDay() === c.dueDay;
  // 매월: 그 달에 발생일이 없으면 말일
  const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  return date.getUTCDate() === Math.min(c.dueDay ?? 0, lastDay);
};

// 그날 발생하는 고정비 합 (순수 함수). date 는 UTC 자정
export function fixedCostOn(costs: FixedCostLike[], date: Date): number {
  const t = date.getTime();
  return costs
    .filter((c) => c.startOn.getTime() <= t && (c.endOn === null || t <= c.endOn.getTime()) && occursOn(c, date))
    .reduce((sum, c) => sum + c.amount, 0);
}
