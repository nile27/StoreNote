import { Injectable } from '@nestjs/common';
import type { Shift } from '@prisma/client';
import type { ScheduleDashboard, ScheduleDay } from '@gagenote/shared';
import { PrismaService } from '../../common/prisma.service.js';
import { todayInSeoul } from '../../common/today.js';
import { calculateLabor, monthRange, weekRange } from '../payroll/labor.js';
import { summarizeWeek } from '../shifts/weekly-summary.js';
import { shiftsOn } from '../work-changes/scheduled-minutes.js';
import { WorkChangesService } from '../work-changes/work-changes.service.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const toText = (d: Date) => d.toISOString().slice(0, 10);

type StaffRow = { id: string; name: string; hourlyWage: number; endedOn: Date | null };

@Injectable()
export class ScheduleService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly workChanges: WorkChangesService,
  ) {}

  // 이번 주 카드, 인건비 카드, 이번 달 급여. 오늘은 Asia/Seoul 기준
  async dashboard(storeId: string): Promise<ScheduleDashboard> {
    const today = todayInSeoul();
    const week = weekRange(today);
    const month = monthRange(today);
    const from = new Date(Math.min(week.from.getTime(), month.from.getTime()));
    const to = new Date(Math.max(week.to.getTime(), month.to.getTime()));

    const staff = await this.loadStaff(storeId, from);
    const shifts = await this.prisma.shift.findMany({ where: { staff: { storeId } } });
    const changes = await this.prisma.workChange.findMany({
      where: { staff: { storeId }, workDate: { gte: from, lte: to } },
      select: { staffId: true, workDate: true, minutesDelta: true, isAbsence: true },
    });

    // 주간 예상 인건비: 지금 반복 근무표 기준, 재직 직원만 (3-3 summarizeWeek 와 같은 기준)
    const current = staff.filter((s) => s.endedOn === null);
    const currentIds = new Set(current.map((s) => s.id));
    const weekly = summarizeWeek(
      shifts.filter((s) => s.effectiveTo === null && currentIds.has(s.staffId)),
      current,
    );

    const cards = Array.from({ length: 7 }, (_, i) => {
      const date = new Date(week.from.getTime() + i * DAY_MS);
      const names = this.workersOn(staff, shifts, date).map((s) => s.name);
      const noteCount = changes.filter((c) => c.workDate.getTime() === date.getTime()).length;
      return { date: toText(date), staffNames: names, workerCount: names.length, noteCount };
    });

    const labor = calculateLabor({ from: month.from, to: month.to, staff, shifts, workChanges: changes });

    return {
      today: toText(today),
      weekLaborCost: weekly.totalPay,
      monthLaborCost: labor.total.pay,
      monthMinutes: labor.total.totalMinutes,
      week: cards,
      payroll: { month: toText(today).slice(0, 7), staff: labor.staff, total: labor.total },
    };
  }

  // 그날 근무자(결근 포함), 근무 시간, 특이사항
  async day(storeId: string, dateText: string): Promise<ScheduleDay> {
    const date = new Date(`${dateText}T00:00:00Z`);
    const staff = await this.loadStaff(storeId, date);
    const shifts = await this.prisma.shift.findMany({ where: { staff: { storeId } } });
    const notes = await this.workChanges.listBetween(storeId, date, date);

    const workers = this.workersOn(staff, shifts, date).map((s) => ({
      staffId: s.id,
      name: s.name,
      shifts: shiftsOn(
        shifts.filter((x) => x.staffId === s.id),
        date,
      )
        .map((x) => ({ startMinute: x.startMinute, endMinute: x.endMinute }))
        .sort((a, b) => a.startMinute - b.startMinute),
      isAbsent: notes.some((n) => n.staffId === s.id && n.isAbsence),
    }));

    return { date: dateText, workers, notes };
  }

  // 매장 직원 중 재직 또는 since 이후 퇴사. 생성 순
  private loadStaff(storeId: string, since: Date): Promise<StaffRow[]> {
    return this.prisma.staff.findMany({
      where: { storeId, OR: [{ endedOn: null }, { endedOn: { gte: since } }] },
      orderBy: { createdAt: 'asc' },
      select: { id: true, name: true, hourlyWage: true, endedOn: true },
    });
  }

  // 그날 근무가 있고 (재직 또는 endedOn ≥ 그날) 인 직원
  private workersOn(staff: StaffRow[], shifts: Shift[], date: Date): StaffRow[] {
    return staff.filter(
      (s) =>
        (s.endedOn === null || s.endedOn.getTime() >= date.getTime()) &&
        shiftsOn(
          shifts.filter((x) => x.staffId === s.id),
          date,
        ).length > 0,
    );
  }
}
