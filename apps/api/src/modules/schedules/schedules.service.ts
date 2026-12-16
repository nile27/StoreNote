import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { Schedule } from '@prisma/client';
import { isRealDate } from '@gagenote/shared';
import type { ScheduleInput, ScheduleList, ScheduleRow } from '@gagenote/shared';
import { PrismaService } from '../../common/prisma.service.js';
import { todayInSeoul } from '../../common/today.js';
import { groupUpcoming, isOccurrence } from './occurrence.js';

const VERSION_CONFLICT_MESSAGE = '다른 곳에서 먼저 바뀌었어요. 최신 내용으로 다시 불러왔어요.';
const NOT_FOUND_MESSAGE = '일정을 찾을 수 없어요';
const BAD_DATE_MESSAGE = '일정에 없는 날짜예요.';

const iso = (d: Date) => d.toISOString().slice(0, 10);
const toDate = (s: string) => new Date(`${s}T00:00:00Z`);

const toRow = (s: Schedule): ScheduleRow => ({
  id: s.id,
  title: s.title,
  startDate: iso(s.startDate),
  repeat: s.repeat,
  version: s.version,
});

@Injectable()
export class SchedulesService {
  constructor(private readonly prisma: PrismaService) {}

  // 일정마다 오늘 이후 첫 회차, 묶음·개수는 서버 계산
  // todayIso 를 안 주면 서버 오늘 (홈은 같은 날짜를 넘겨 일관성 유지)
  async list(storeId: string, todayIso: string = iso(todayInSeoul())): Promise<ScheduleList> {
    const today = toDate(todayIso);
    // 완료 기록은 다음 회차(오늘 이후) 비교에만 쓰므로 오늘 이후만 읽음
    const schedules = await this.prisma.schedule.findMany({
      where: { storeId },
      include: { dones: { where: { occurrenceDate: { gte: today } } } },
    });
    const grouped = groupUpcoming(
      schedules.map((s) => ({
        id: s.id,
        title: s.title,
        repeat: s.repeat,
        startDate: iso(s.startDate),
        version: s.version,
        createdAt: s.createdAt.toISOString(),
        doneDates: s.dones.map((d) => iso(d.occurrenceDate)),
      })),
      iso(today),
    );
    return { ...grouped, hasAny: schedules.length > 0 };
  }

  async create(storeId: string, input: ScheduleInput): Promise<ScheduleRow> {
    return toRow(await this.prisma.schedule.create({ data: { storeId, ...input, startDate: toDate(input.startDate) } }));
  }

  // 읽기 → version 비교 → 쓰기 한 트랜잭션. 모든 회차에 적용, 완료 기록은 그대로
  async update(storeId: string, id: string, input: ScheduleInput, version: number): Promise<ScheduleRow> {
    return this.prisma.$transaction(async (tx) => {
      const current = await tx.schedule.findFirst({ where: { id, storeId } });
      if (!current) throw new NotFoundException(NOT_FOUND_MESSAGE);
      if (current.version !== version) throw new ConflictException(VERSION_CONFLICT_MESSAGE);
      const { count } = await tx.schedule.updateMany({
        where: { id, storeId, version },
        data: { ...input, startDate: toDate(input.startDate), version: { increment: 1 } },
      });
      if (count === 0) throw new ConflictException(VERSION_CONFLICT_MESSAGE);
      return toRow(await tx.schedule.findUniqueOrThrow({ where: { id } }));
    });
  }

  // 실제 삭제 (완료 기록은 cascade)
  async remove(storeId: string, id: string): Promise<void> {
    const { count } = await this.prisma.schedule.deleteMany({ where: { id, storeId } });
    if (count === 0) throw new NotFoundException(NOT_FOUND_MESSAGE);
  }

  // 회차 완료. 이미 완료면 그대로
  async markDone(storeId: string, id: string, date: string): Promise<void> {
    const schedule = await this.prisma.schedule.findFirst({ where: { id, storeId } });
    if (!schedule) throw new NotFoundException(NOT_FOUND_MESSAGE);
    if (!isRealDate(date) || !isOccurrence({ startDate: iso(schedule.startDate), repeat: schedule.repeat }, date)) {
      throw new BadRequestException(BAD_DATE_MESSAGE);
    }
    await this.prisma.scheduleDone.upsert({
      where: { scheduleId_occurrenceDate: { scheduleId: id, occurrenceDate: toDate(date) } },
      create: { scheduleId: id, occurrenceDate: toDate(date) },
      update: {},
    });
  }

  // 완료 취소. 완료가 아니어도 성공
  async unmarkDone(storeId: string, id: string, date: string): Promise<void> {
    const schedule = await this.prisma.schedule.findFirst({ where: { id, storeId } });
    if (!schedule) throw new NotFoundException(NOT_FOUND_MESSAGE);
    if (!isRealDate(date)) throw new BadRequestException(BAD_DATE_MESSAGE);
    await this.prisma.scheduleDone.deleteMany({ where: { scheduleId: id, occurrenceDate: toDate(date) } });
  }
}
