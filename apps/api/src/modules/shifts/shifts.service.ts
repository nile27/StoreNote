import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma, Shift } from '@prisma/client';
import type { ShiftInput, ShiftItem, WeeklySummary } from '@gagenote/shared';
import { PrismaService } from '../../common/prisma.service.js';
import { todayInSeoul } from '../../common/today.js';
import { summarizeWeek } from './weekly-summary.js';

const VERSION_CONFLICT_MESSAGE = '다른 곳에서 먼저 바뀌었어요. 최신 내용으로 다시 불러왔어요.';
const OVERLAP_MESSAGE = '이 직원은 그 시간에 이미 근무가 있어요.';
const NOT_FOUND_MESSAGE = '근무를 찾을 수 없어요';

const toDate = (s: string) => new Date(`${s}T00:00:00Z`);
const toText = (d: Date) => d.toISOString().slice(0, 10);
const laterOf = (a: Date, b: Date) => (a.getTime() >= b.getTime() ? a : b);
// 월(1)~일(0) 순서 키
const weekdayOrder = (w: number) => (w + 6) % 7;

const toItem = (s: Shift): ShiftItem => ({
  id: s.id,
  staffId: s.staffId,
  weekday: s.weekday,
  startMinute: s.startMinute,
  endMinute: s.endMinute,
  effectiveFrom: toText(s.effectiveFrom),
  version: s.version,
});

type Tx = Prisma.TransactionClient;

@Injectable()
export class ShiftsService {
  constructor(private readonly prisma: PrismaService) {}

  // 지금 줄(effectiveTo 없음)만, 퇴사 직원 제외. 월~일 → 시작 시간 순
  async list(storeId: string): Promise<ShiftItem[]> {
    const rows = await this.prisma.shift.findMany({
      where: { effectiveTo: null, staff: { storeId, endedOn: null } },
    });
    rows.sort((a, b) => weekdayOrder(a.weekday) - weekdayOrder(b.weekday) || a.startMinute - b.startMinute);
    return rows.map(toItem);
  }

  // 지금 반복 근무표 기준 주간 요약. 직원은 만든 순서, 계산은 summarizeWeek
  async summary(storeId: string): Promise<WeeklySummary> {
    const staff = await this.prisma.staff.findMany({
      where: { storeId, endedOn: null },
      orderBy: { createdAt: 'asc' },
      select: { id: true, hourlyWage: true },
    });
    const shifts = await this.prisma.shift.findMany({
      where: { effectiveTo: null, staff: { storeId, endedOn: null } },
      select: { staffId: true, weekday: true, startMinute: true, endMinute: true },
    });
    return summarizeWeek(shifts, staff);
  }

  // 요일마다 한 줄, 하나라도 겹치면 전체 취소
  async create(storeId: string, input: ShiftInput): Promise<ShiftItem[]> {
    return this.prisma.$transaction(async (tx) => {
      await this.assertStaff(tx, storeId, input.staffId);
      const from = toDate(input.effectiveFrom);
      const created: Shift[] = [];
      for (const weekday of input.weekdays) {
        await this.assertNoOverlap(tx, input.staffId, weekday, input.startMinute, input.endMinute, from);
        created.push(
          await tx.shift.create({
            data: {
              staffId: input.staffId,
              weekday,
              startMinute: input.startMinute,
              endMinute: input.endMinute,
              effectiveFrom: from,
            },
          }),
        );
      }
      created.sort((a, b) => weekdayOrder(a.weekday) - weekdayOrder(b.weekday));
      return created.map(toItem);
    });
  }

  // 기존 줄을 닫고(effectiveTo) 새 줄 생성. 기존 줄 내용은 그대로
  async update(
    storeId: string,
    shiftId: string,
    input: ShiftInput,
    weekday: number,
    version: number,
  ): Promise<ShiftItem> {
    return this.prisma.$transaction(async (tx) => {
      const old = await this.findOpen(tx, storeId, shiftId);
      await this.assertStaff(tx, storeId, input.staffId);
      const from = toDate(input.effectiveFrom);
      await this.close(tx, storeId, shiftId, laterOf(from, old.effectiveFrom), version);
      await this.assertNoOverlap(tx, input.staffId, weekday, input.startMinute, input.endMinute, from, shiftId);
      const row = await tx.shift.create({
        data: {
          staffId: input.staffId,
          weekday,
          startMinute: input.startMinute,
          endMinute: input.endMinute,
          effectiveFrom: from,
        },
      });
      return toItem(row);
    });
  }

  // 행은 남기고 오늘부터 빠지게 effectiveTo 만 기록
  async remove(storeId: string, shiftId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const old = await this.findOpen(tx, storeId, shiftId);
      const { count } = await tx.shift.updateMany({
        where: { id: shiftId, effectiveTo: null },
        data: { effectiveTo: laterOf(todayInSeoul(), old.effectiveFrom) },
      });
      if (count === 0) throw new NotFoundException(NOT_FOUND_MESSAGE);
    });
  }

  private async findOpen(tx: Tx, storeId: string, shiftId: string): Promise<Shift> {
    const row = await tx.shift.findFirst({
      where: { id: shiftId, effectiveTo: null, staff: { storeId, endedOn: null } },
    });
    if (!row) throw new NotFoundException(NOT_FOUND_MESSAGE);
    return row;
  }

  private async assertStaff(tx: Tx, storeId: string, staffId: string): Promise<void> {
    const staff = await tx.staff.findFirst({ where: { id: staffId, storeId, endedOn: null }, select: { id: true } });
    if (!staff) throw new NotFoundException('직원을 찾을 수 없어요');
  }

  // version 조건 일괄 수정. 0건이면 다시 확인해 404 또는 409
  private async close(tx: Tx, storeId: string, shiftId: string, effectiveTo: Date, version: number): Promise<void> {
    const { count } = await tx.shift.updateMany({
      where: { id: shiftId, effectiveTo: null, version },
      data: { effectiveTo },
    });
    if (count === 0) {
      await this.findOpen(tx, storeId, shiftId);
      throw new ConflictException(VERSION_CONFLICT_MESSAGE);
    }
  }

  // 같은 직원·요일, 시간 [start, end) 겹침, 적용 기간 겹침(기존 effectiveTo 없음 또는 > 새 시작일)
  private async assertNoOverlap(
    tx: Tx,
    staffId: string,
    weekday: number,
    startMinute: number,
    endMinute: number,
    from: Date,
    excludeId?: string,
  ): Promise<void> {
    const candidates = await tx.shift.findMany({
      where: {
        staffId,
        weekday,
        ...(excludeId ? { id: { not: excludeId } } : {}),
        startMinute: { lt: endMinute },
        endMinute: { gt: startMinute },
        OR: [{ effectiveTo: null }, { effectiveTo: { gt: from } }],
      },
      select: { id: true, effectiveFrom: true, effectiveTo: true },
    });
    // 길이 0 줄(effectiveTo = effectiveFrom)은 적용되는 날이 없어 제외. Prisma 는 컬럼끼리 비교 불가
    const hit = candidates.some((c) => c.effectiveTo === null || c.effectiveTo > c.effectiveFrom);
    if (hit) throw new ConflictException(OVERLAP_MESSAGE);
  }
}
