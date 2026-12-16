import { Injectable } from '@nestjs/common';
import type { HomeSummary } from '@gagenote/shared';
import { todayInSeoul } from '../../common/today.js';
import { FinanceMonthService } from '../finance/finance-month.service.js';
import { FinanceService } from '../finance/finance.service.js';
import { ItemsService } from '../inventory/items.service.js';
import { ScheduleService } from '../schedule/schedule.service.js';
import { SchedulesService } from '../schedules/schedules.service.js';
import { barRatios, recentMonths } from './home.js';

const UPCOMING_LIMIT = 3;

@Injectable()
export class HomeService {
  constructor(
    private readonly months: FinanceMonthService,
    private readonly finance: FinanceService,
    private readonly items: ItemsService,
    private readonly schedule: ScheduleService,
    private readonly schedules: SchedulesService,
  ) {}

  // 기존 서비스 값을 모아 내려 줌. 오늘은 Asia/Seoul 기준
  async summary(storeId: string): Promise<HomeSummary> {
    const date = todayInSeoul().toISOString().slice(0, 10);
    const keys = recentMonths(date.slice(0, 7));

    const [totals, day, purchase, workDay, list] = await Promise.all([
      Promise.all(keys.map((k) => this.months.monthTotal(storeId, k, date))),
      this.finance.getDay(storeId, date),
      this.items.purchaseList(storeId),
      this.schedule.day(storeId, date),
      this.schedules.list(storeId, date),
    ]);

    const ratios = barRatios(totals.map((t) => t.net));
    const { net, salesTotal, expenseTotal } = totals[totals.length - 1];

    return {
      date,
      thisMonth: { net, salesTotal, expenseTotal },
      months: keys.map((month, i) => ({
        month,
        label: `${Number(month.slice(5))}월`,
        net: totals[i].net,
        barRatio: ratios[i],
      })),
      today: { net: day.summary.net },
      purchase: {
        count: purchase.length,
        items: purchase.map((i) => ({ id: i.id, name: i.name, unit: i.unit, needQty: i.needQty })),
      },
      todayWorkers: workDay.workers
        .filter((w) => !w.isAbsent)
        .map((w) => ({ staffId: w.staffId, name: w.name, shifts: w.shifts })),
      upcoming: [...list.today, ...list.thisWeek, ...list.later].slice(0, UPCOMING_LIMIT),
    };
  }
}
