import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma, Shift, Staff, WorkChange } from '@prisma/client';
import type { WorkChangeInput, WorkChangeItem } from '@gagenote/shared';
import { PrismaService } from '../../common/prisma.service.js';
import { scheduledMinutesOn } from './scheduled-minutes.js';

const VERSION_CONFLICT_MESSAGE = '다른 곳에서 먼저 바뀌었어요. 최신 내용으로 다시 불러왔어요.';
const ABSENT_MESSAGE = '이 날은 이미 결근으로 기록돼 있어요.';
const HAS_CHANGE_MESSAGE = '이 날은 이미 추가·변경 근무 기록이 있어요.';
const NO_SHIFT_MESSAGE = '이 날은 근무표에 근무가 없어요.';
const KIND_LOCKED_MESSAGE = '결근 여부는 바꿀 수 없어요.';
const NOT_FOUND_MESSAGE = '기록을 찾을 수 없어요';

const toDate = (s: string) => new Date(`${s}T00:00:00Z`);
const toText = (d: Date) => d.toISOString().slice(0, 10);

type Tx = Prisma.TransactionClient;
type Row = WorkChange & { staff: Pick<Staff, 'name' | 'hourlyWage'> };

@Injectable()
export class WorkChangesService {
  constructor(private readonly prisma: PrismaService) {}

  // 그 달 기록, 퇴사 직원 포함. workDate → createdAt 순
  async list(storeId: string, month: string): Promise<WorkChangeItem[]> {
    const from = toDate(`${month}-01`);
    const to = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + 1, 0));
    return this.listBetween(storeId, from, to);
  }

  // from~to(포함) 기록, 퇴사 직원 포함. workDate → createdAt 순
  async listBetween(storeId: string, from: Date, to: Date): Promise<WorkChangeItem[]> {
    const rows = await this.prisma.workChange.findMany({
      where: { staff: { storeId }, workDate: { gte: from, lte: to } },
      include: { staff: { select: { name: true, hourlyWage: true } } },
      orderBy: [{ workDate: 'asc' }, { createdAt: 'asc' }],
    });
    return this.toItems(this.prisma, rows);
  }

  async create(storeId: string, input: WorkChangeInput): Promise<WorkChangeItem> {
    return this.prisma.$transaction(async (tx) => {
      await this.lockStaff(tx, storeId, input.staffId);
      await this.assertNoConflict(tx, input);
      await this.assertAbsenceDay(tx, input);
      const row = await tx.workChange.create({
        data: {
          staffId: input.staffId,
          workDate: toDate(input.workDate),
          minutesDelta: input.minutesDelta,
          isAbsence: input.isAbsence,
          memo: input.memo,
        },
        include: { staff: { select: { name: true, hourlyWage: true } } },
      });
      return (await this.toItems(tx, [row]))[0];
    });
  }

  // 결근 여부는 수정으로 바뀌지 않음. 읽기 → 비교 → 쓰기를 한 트랜잭션에서
  async update(storeId: string, id: string, input: WorkChangeInput, version: number): Promise<WorkChangeItem> {
    return this.prisma.$transaction(async (tx) => {
      const old = await tx.workChange.findFirst({ where: { id, staff: { storeId } } });
      if (!old) throw new NotFoundException(NOT_FOUND_MESSAGE);
      // 직원이 그대로면 퇴사 직원 기록도 수정 가능, 다른 직원으로 바꿀 때만 재직 요구
      await this.lockStaff(tx, storeId, input.staffId, old.staffId !== input.staffId);
      if (old.isAbsence !== input.isAbsence) throw new BadRequestException(KIND_LOCKED_MESSAGE);
      if (old.version !== version) throw new ConflictException(VERSION_CONFLICT_MESSAGE);
      await this.assertNoConflict(tx, input, id);
      await this.assertAbsenceDay(tx, input);
      const { count } = await tx.workChange.updateMany({
        where: { id, version },
        data: {
          staffId: input.staffId,
          workDate: toDate(input.workDate),
          minutesDelta: input.minutesDelta,
          memo: input.memo,
          version: { increment: 1 },
        },
      });
      if (count === 0) throw new ConflictException(VERSION_CONFLICT_MESSAGE);
      const row = await tx.workChange.findUniqueOrThrow({
        where: { id },
        include: { staff: { select: { name: true, hourlyWage: true } } },
      });
      return (await this.toItems(tx, [row]))[0];
    });
  }

  // 실제 삭제 (결근이면 결근 취소)
  async remove(storeId: string, id: string): Promise<void> {
    const { count } = await this.prisma.workChange.deleteMany({ where: { id, staff: { storeId } } });
    if (count === 0) throw new NotFoundException(NOT_FOUND_MESSAGE);
  }

  // 매장 소속·재직 직원 확인(404) + 직원 행 잠금. 같은 직원의 동시 요청을 줄 세워 중복 검사 보장
  private async lockStaff(tx: Tx, storeId: string, staffId: string, requireActive = true): Promise<void> {
    const rows = await tx.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "Staff" WHERE "id" = ${staffId} AND "storeId" = ${storeId}
      AND (${!requireActive} OR "endedOn" IS NULL) FOR UPDATE`;
    if (rows.length === 0) throw new NotFoundException('직원을 찾을 수 없어요');
  }

  // 같은 직원·같은 날: 결근이 있으면 무엇이든 409, 결근 추가는 ± 기록이 있어도 409. 수정이면 자기 자신 제외
  private async assertNoConflict(tx: Tx, input: WorkChangeInput, excludeId?: string): Promise<void> {
    const others = await tx.workChange.findMany({
      where: {
        staffId: input.staffId,
        workDate: toDate(input.workDate),
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: { isAbsence: true },
    });
    if (others.some((o) => o.isAbsence)) throw new ConflictException(ABSENT_MESSAGE);
    if (input.isAbsence && others.length > 0) throw new ConflictException(HAS_CHANGE_MESSAGE);
  }

  // 결근은 그날 적용 근무가 있어야 함
  private async assertAbsenceDay(tx: Tx, input: WorkChangeInput): Promise<void> {
    if (!input.isAbsence) return;
    const shifts = await tx.shift.findMany({ where: { staffId: input.staffId } });
    if (scheduledMinutesOn(shifts, toDate(input.workDate)) === 0) throw new BadRequestException(NO_SHIFT_MESSAGE);
  }

  // 읽을 때마다 근무표로 계산. 금액 = 부호 × floor(|분| × 시급 / 60), 주 분은 지금 반복 근무표 합 (summarizeWeek 와 같은 기준)
  private async toItems(client: Tx | PrismaService, rows: Row[]): Promise<WorkChangeItem[]> {
    const staffIds = [...new Set(rows.map((r) => r.staffId))];
    const shifts: Shift[] =
      staffIds.length === 0 ? [] : await client.shift.findMany({ where: { staffId: { in: staffIds } } });
    return rows.map((r) => {
      const mine = shifts.filter((s) => s.staffId === r.staffId);
      const minutes = r.isAbsence ? -scheduledMinutesOn(mine, r.workDate) : r.minutesDelta;
      const pay = Math.floor((Math.abs(minutes) * r.staff.hourlyWage) / 60);
      return {
        id: r.id,
        staffId: r.staffId,
        staffName: r.staff.name,
        workDate: toText(r.workDate),
        minutesDelta: r.minutesDelta,
        isAbsence: r.isAbsence,
        memo: r.memo,
        version: r.version,
        minutes,
        amount: minutes < 0 ? -pay : pay,
        staffWeeklyMinutes: mine
          .filter((s) => s.effectiveTo === null)
          .reduce((sum, s) => sum + (s.endMinute - s.startMinute), 0),
      };
    });
  }
}
