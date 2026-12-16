import { Injectable } from '@nestjs/common';
import type { FinanceMonth, FinanceOverview, MonthExpenses, MonthOverview } from '@gagenote/shared';
import { PrismaService } from '../../common/prisma.service.js';
import { todayInSeoul } from '../../common/today.js';
import { calculateLabor } from '../payroll/labor.js';
import { fixedCostOn } from './fixed-cost-on.js';
import { buildMonth, buildOverview, monthEnd, monthParts, type MonthInput } from './month.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const toDate = (iso: string) => new Date(`${iso}T00:00:00Z`);
const toIso = (d: Date) => d.toISOString().slice(0, 10);

// "YYYY-MM" 에 delta 달을 더함
function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}`;
}

type Loaded = {
  input: MonthInput;
  expenseRows: { id: string; date: string; name: string; amount: number }[];
  fixedCostNames: string[];
};

@Injectable()
export class FinanceMonthService {
  constructor(private readonly prisma: PrismaService) {}

  async month(storeId: string, month: string): Promise<FinanceMonth> {
    const today = toIso(todayInSeoul());
    return buildMonth((await this.load(storeId, month, today)).input, today);
  }

  async overview(storeId: string): Promise<FinanceOverview> {
    const today = toIso(todayInSeoul());
    const thisKey = today.slice(0, 7);
    const lastKey = shiftMonth(thisKey, -1);
    return {
      thisMonth: await this.overviewOf(storeId, thisKey, today),
      lastMonth: await this.overviewOf(storeId, lastKey, today),
      lastMonthLabel: `${Number(lastKey.slice(5))}월`,
    };
  }

  async expenses(storeId: string, month: string): Promise<MonthExpenses> {
    const today = toIso(todayInSeoul());
    const { input, expenseRows } = await this.load(storeId, month, today);
    const parts = monthParts(input, today);
    // 오늘 이후 지출은 합계와 같은 범위 규칙으로 뺌 (정렬은 load 에서)
    const items = expenseRows
      .filter((e) => e.date <= today)
      .map(({ id, date, name, amount }) => ({ id, date, name, amount }));
    return {
      items,
      otherTotal: parts.other,
      fixedCostTotal: parts.fixedCost,
      laborTotal: parts.labor,
      expenseTotal: parts.other + parts.fixedCost + parts.labor,
    };
  }

  private async overviewOf(storeId: string, month: string, today: string): Promise<MonthOverview> {
    const { input, fixedCostNames } = await this.load(storeId, month, today);
    return buildOverview(buildMonth(input, today), monthParts(input, today), fixedCostNames);
  }

  // 한 달 데이터를 한 번에 읽고 날마다 메모리에서 계산 (날마다 DB 조회 안 함)
  private async load(storeId: string, month: string, today: string): Promise<Loaded> {
    const first = `${month}-01`;
    const empty: Loaded = {
      input: { month, sales: [], expenses: [], fixedCostByDate: {}, laborByDate: {} },
      expenseRows: [],
      fixedCostNames: [],
    };
    if (first > today) return empty;
    const monthLast = monthEnd(month);
    const last = monthLast < today ? monthLast : today;
    const from = toDate(first);
    const to = toDate(last);
    const range = { gte: from, lte: to };

    const [sales, expenses, costs, staff, shifts, workChanges] = await Promise.all([
      this.prisma.dailySale.findMany({ where: { storeId, saleDate: range } }),
      this.prisma.expense.findMany({ where: { storeId, expenseDate: range } }),
      this.prisma.fixedCost.findMany({
        where: { storeId, startOn: { lte: to }, OR: [{ endOn: null }, { endOn: { gte: from } }] },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.staff.findMany({
        where: { storeId, OR: [{ endedOn: null }, { endedOn: { gte: from } }] },
        select: { id: true, name: true, hourlyWage: true, endedOn: true },
      }),
      this.prisma.shift.findMany({ where: { staff: { storeId } } }),
      this.prisma.workChange.findMany({
        where: { staff: { storeId }, workDate: range },
        select: { staffId: true, workDate: true, minutesDelta: true, isAbsence: true },
      }),
    ]);

    const fixedCostByDate: Record<string, number> = {};
    const laborByDate: Record<string, number> = {};
    const named = new Set<string>();
    for (let t = from.getTime(); t <= to.getTime(); t += DAY_MS) {
      const day = new Date(t);
      const iso = toIso(day);
      fixedCostByDate[iso] = fixedCostOn(costs, day);
      laborByDate[iso] = calculateLabor({ from: day, to: day, staff, shifts, workChanges }).total.pay;
      // 금액과 상관없이 그날 발생한 고정비 이름 (금액 1 로 바꿔 발생 여부만 판정)
      for (const c of costs) if (fixedCostOn([{ ...c, amount: 1 }], day) > 0) named.add(c.id);
    }

    return {
      input: {
        month,
        sales: sales.map((s) => ({ date: toIso(s.saleDate), channelName: s.channelName, amount: s.amount })),
        expenses: expenses.map((e) => ({ date: toIso(e.expenseDate), name: e.name, amount: e.amount })),
        fixedCostByDate,
        laborByDate,
      },
      // 최근 날짜부터, 같은 날은 나중에 만든 것 먼저. createdAt 이 같은 밀리초면 읽은 순서(입력 순서)의 반대
      // (id 는 uuid 라 순서 정보가 없어 DB orderBy 로는 같은 밀리초 줄을 결정적으로 못 가름)
      expenseRows: expenses
        .map((e, index) => ({ e, index }))
        .sort(
          (a, b) =>
            b.e.expenseDate.getTime() - a.e.expenseDate.getTime() ||
            b.e.createdAt.getTime() - a.e.createdAt.getTime() ||
            b.index - a.index,
        )
        .map(({ e }) => ({ id: e.id, date: toIso(e.expenseDate), name: e.name, amount: e.amount })),
      fixedCostNames: costs.filter((c) => named.has(c.id)).map((c) => c.name),
    };
  }
}
