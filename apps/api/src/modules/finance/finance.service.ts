import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { DailySale, Expense } from '@prisma/client';
import type { ExpenseInput, ExpenseRow, FinanceDay, SaleInput, SaleRow } from '@gagenote/shared';
import { PrismaService } from '../../common/prisma.service.js';
import { calculateLabor } from '../payroll/labor.js';
import { daySummary } from './day-summary.js';
import { fixedCostOn } from './fixed-cost-on.js';

const VERSION_CONFLICT_MESSAGE = '다른 곳에서 먼저 바뀌었어요. 최신 내용으로 다시 불러왔어요.';
const NOT_FOUND_MESSAGE = '항목을 찾을 수 없어요';

// "YYYY-MM-DD" → Date 칸 값(UTC 자정)
const toDate = (iso: string) => new Date(`${iso}T00:00:00Z`);

const toSaleRow = (s: DailySale): SaleRow => ({
  id: s.id,
  channelName: s.channelName,
  amount: s.amount,
  version: s.version,
});

const toExpenseRow = (e: Expense): ExpenseRow => ({
  id: e.id,
  name: e.name,
  amount: e.amount,
  version: e.version,
});

@Injectable()
export class FinanceService {
  constructor(private readonly prisma: PrismaService) {}

  // 그날 매출·기타 지출을 만든 순서로, 합계는 서버 계산. 지출 = 기타 지출 + 그날 고정비 + 그날 인건비
  async getDay(storeId: string, date: string): Promise<FinanceDay> {
    const day = toDate(date);
    const [sales, expenses, fixedCost, labor] = await Promise.all([
      this.prisma.dailySale.findMany({ where: { storeId, saleDate: day }, orderBy: { createdAt: 'asc' } }),
      this.prisma.expense.findMany({ where: { storeId, expenseDate: day }, orderBy: { createdAt: 'asc' } }),
      this.fixedCostOf(storeId, day),
      this.laborOf(storeId, day),
    ]);
    const other = expenses.reduce((sum, e) => sum + e.amount, 0);
    return {
      date,
      sales: sales.map(toSaleRow),
      expenses: expenses.map(toExpenseRow),
      summary: daySummary(
        sales.map((s) => s.amount),
        [...expenses.map((e) => e.amount), fixedCost, labor],
      ),
      expenseParts: { other, fixedCost, labor },
    };
  }

  // 그날 발생하는 고정비 합
  private async fixedCostOf(storeId: string, day: Date): Promise<number> {
    const costs = await this.prisma.fixedCost.findMany({
      where: { storeId, startOn: { lte: day }, OR: [{ endOn: null }, { endOn: { gte: day } }] },
    });
    return fixedCostOn(costs, day);
  }

  // 그날 인건비: 하루짜리 기간으로 calculateLabor 호출
  private async laborOf(storeId: string, day: Date): Promise<number> {
    const [staff, shifts, workChanges] = await Promise.all([
      this.prisma.staff.findMany({
        where: { storeId, OR: [{ endedOn: null }, { endedOn: { gte: day } }] },
        select: { id: true, name: true, hourlyWage: true, endedOn: true },
      }),
      this.prisma.shift.findMany({ where: { staff: { storeId } } }),
      this.prisma.workChange.findMany({
        where: { staff: { storeId }, workDate: day },
        select: { staffId: true, workDate: true, minutesDelta: true, isAbsence: true },
      }),
    ]);
    return calculateLabor({ from: day, to: day, staff, shifts, workChanges }).total.pay;
  }

  async createSale(storeId: string, input: SaleInput): Promise<SaleRow> {
    const created = await this.prisma.dailySale.create({
      data: { storeId, saleDate: toDate(input.saleDate), channelName: input.channelName, amount: input.amount },
    });
    return toSaleRow(created);
  }

  // 읽기 → 비교 → 쓰기를 한 트랜잭션에서. 날짜는 바꾸지 않음
  async updateSale(
    storeId: string,
    id: string,
    input: { channelName: string; amount: number },
    version: number,
  ): Promise<SaleRow> {
    return this.prisma.$transaction(async (tx) => {
      const current = await tx.dailySale.findFirst({ where: { id, storeId } });
      if (!current) throw new NotFoundException(NOT_FOUND_MESSAGE);
      if (current.version !== version) throw new ConflictException(VERSION_CONFLICT_MESSAGE);
      // 동시 요청은 version 조건으로 한 건만 통과
      const { count } = await tx.dailySale.updateMany({
        where: { id, storeId, version },
        data: { ...input, version: { increment: 1 } },
      });
      if (count === 0) throw new ConflictException(VERSION_CONFLICT_MESSAGE);
      return toSaleRow(await tx.dailySale.findUniqueOrThrow({ where: { id } }));
    });
  }

  // 실제 삭제
  async removeSale(storeId: string, id: string): Promise<void> {
    const { count } = await this.prisma.dailySale.deleteMany({ where: { id, storeId } });
    if (count === 0) throw new NotFoundException(NOT_FOUND_MESSAGE);
  }

  async createExpense(storeId: string, input: ExpenseInput): Promise<ExpenseRow> {
    const created = await this.prisma.expense.create({
      data: { storeId, expenseDate: toDate(input.expenseDate), name: input.name, amount: input.amount },
    });
    return toExpenseRow(created);
  }

  async updateExpense(
    storeId: string,
    id: string,
    input: { name: string; amount: number },
    version: number,
  ): Promise<ExpenseRow> {
    return this.prisma.$transaction(async (tx) => {
      const current = await tx.expense.findFirst({ where: { id, storeId } });
      if (!current) throw new NotFoundException(NOT_FOUND_MESSAGE);
      if (current.version !== version) throw new ConflictException(VERSION_CONFLICT_MESSAGE);
      const { count } = await tx.expense.updateMany({
        where: { id, storeId, version },
        data: { ...input, version: { increment: 1 } },
      });
      if (count === 0) throw new ConflictException(VERSION_CONFLICT_MESSAGE);
      return toExpenseRow(await tx.expense.findUniqueOrThrow({ where: { id } }));
    });
  }

  async removeExpense(storeId: string, id: string): Promise<void> {
    const { count } = await this.prisma.expense.deleteMany({ where: { id, storeId } });
    if (count === 0) throw new NotFoundException(NOT_FOUND_MESSAGE);
  }
}
