import type {
  FinanceMonth,
  MonthDay,
  MonthOverview,
  MonthParts,
  MonthWeek,
} from '@gagenote/shared';

const DAY_MS = 24 * 60 * 60 * 1000;

export type MonthInput = {
  month: string; // YYYY-MM
  sales: { date: string; channelName: string; amount: number }[];
  expenses: { date: string; name: string; amount: number }[];
  fixedCostByDate: Record<string, number>;
  laborByDate: Record<string, number>;
};

const pad = (n: number) => String(n).padStart(2, '0');
const toIso = (t: number) => new Date(t).toISOString().slice(0, 10);
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

// 매출 대비 비율 %, 소수 첫째 자리 반올림. 매출 0 이면 null
export function ratio(part: number, sales: number): number | null {
  if (sales === 0) return null;
  return Math.round((part / sales) * 1000) / 10;
}

// 그 달 말일 "YYYY-MM-DD" (범위 계산은 이 한 곳)
// "YYYY-MM" 에 delta 달을 더함
export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}`;
}

export function monthEnd(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return `${month}-${pad(new Date(Date.UTC(y, m, 0)).getUTCDate())}`;
}

// 그 달 1일과 (오늘 이후는 뺀) 마지막 날. 범위가 없으면 null
function rangeOf(month: string, today: string): { first: string; last: string; monthLast: string } | null {
  const monthLast = monthEnd(month);
  const first = `${month}-01`;
  if (first > today) return null;
  return { first, last: monthLast < today ? monthLast : today, monthLast };
}

function* eachDay(from: string, to: string): Generator<string> {
  for (let t = Date.parse(`${from}T00:00:00Z`); t <= Date.parse(`${to}T00:00:00Z`); t += DAY_MS) yield toIso(t);
}

// 한 달 손익 (순수 함수). 오늘 이후 날짜는 무시, 값 있는 날만 days
export function buildMonth(input: MonthInput, today: string): FinanceMonth {
  const range = rangeOf(input.month, today);
  const monthLast = monthEnd(input.month);
  const inRange = (d: string) => range !== null && d >= range.first && d <= range.last;

  const sales = input.sales.filter((s) => inRange(s.date));
  const expenses = input.expenses.filter((e) => inRange(e.date));

  // 채널: 합 큰 순, 같으면 이름 순
  const channelSum = new Map<string, number>();
  for (const s of sales) channelSum.set(s.channelName, (channelSum.get(s.channelName) ?? 0) + s.amount);
  const channels = [...channelSum.keys()].sort(
    (a, b) => channelSum.get(b)! - channelSum.get(a)! || (a < b ? -1 : a > b ? 1 : 0),
  );

  const days: MonthDay[] = [];
  if (range) {
    for (const date of eachDay(range.first, range.last)) {
      const daySales = sales.filter((s) => s.date === date);
      const other = sum(expenses.filter((e) => e.date === date).map((e) => e.amount));
      const fixed = input.fixedCostByDate[date] ?? 0;
      const labor = input.laborByDate[date] ?? 0;
      const salesTotal = sum(daySales.map((s) => s.amount));
      if (salesTotal === 0 && other === 0 && fixed === 0 && labor === 0) continue;
      const expenseTotal = other + fixed + labor;
      days.push({
        date,
        channelAmounts: channels.map((c) => sum(daySales.filter((s) => s.channelName === c).map((s) => s.amount))),
        salesTotal,
        expenseTotal,
        net: salesTotal - expenseTotal,
      });
    }
  }

  const aggregate = (rows: MonthDay[]) => {
    const salesTotal = sum(rows.map((r) => r.salesTotal));
    const expenseTotal = sum(rows.map((r) => r.expenseTotal));
    return {
      channelAmounts: channels.map((_, i) => sum(rows.map((r) => r.channelAmounts[i]))),
      salesTotal,
      expenseTotal,
      net: salesTotal - expenseTotal,
    };
  };

  // 주: 월~일, 그 달에 걸친 부분만. 1일이 든 주가 1주차
  const weeks: MonthWeek[] = [];
  let from = `${input.month}-01`;
  while (from <= monthLast) {
    const offset = (new Date(`${from}T00:00:00Z`).getUTCDay() + 6) % 7;
    const sunday = toIso(Date.parse(`${from}T00:00:00Z`) + (6 - offset) * DAY_MS);
    const to = sunday < monthLast ? sunday : monthLast;
    const rows = days.filter((d) => d.date >= from && d.date <= to);
    weeks.push({
      index: weeks.length + 1,
      from,
      to,
      ...aggregate(rows),
      hasData: rows.length > 0,
      inProgress: from <= today && today <= to,
    });
    from = toIso(Date.parse(`${to}T00:00:00Z`) + DAY_MS);
  }

  return { month: input.month, channels, days, weeks, total: aggregate(days) };
}

// 날짜 범위 규칙(오늘까지)을 적용한 지출 구성 금액
export function monthParts(input: MonthInput, today: string): Omit<MonthParts, 'net'> {
  const range = rangeOf(input.month, today);
  const inRange = (d: string) => range !== null && d >= range.first && d <= range.last;
  const sumMap = (map: Record<string, number>) =>
    sum(Object.entries(map).filter(([d]) => inRange(d)).map(([, v]) => v));
  return {
    other: sum(input.expenses.filter((e) => inRange(e.date)).map((e) => e.amount)),
    fixedCost: sumMap(input.fixedCostByDate),
    labor: sumMap(input.laborByDate),
  };
}

// 한 달 요약 (상단 카드·비율 카드)
export function buildOverview(
  result: FinanceMonth,
  parts: Omit<MonthParts, 'net'>,
  fixedCostNames: string[],
): MonthOverview {
  const { salesTotal, expenseTotal, net } = result.total;
  return {
    salesTotal,
    expenseTotal,
    net,
    channels: result.channels.map((name, i) => ({
      name,
      amount: result.total.channelAmounts[i],
      ratio: ratio(result.total.channelAmounts[i], salesTotal),
    })),
    parts: { ...parts, net },
    partRatios: {
      fixedCost: ratio(parts.fixedCost, salesTotal),
      labor: ratio(parts.labor, salesTotal),
      other: ratio(parts.other, salesTotal),
      net: ratio(net, salesTotal),
    },
    fixedCostNames,
  };
}
