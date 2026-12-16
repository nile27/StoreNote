import { BadRequestException, Controller, Get, Param, Res, UseGuards } from '@nestjs/common';
import type { Store } from '@prisma/client';
import type { FinanceMonth, FinanceOverview, MonthExpenses } from '@gagenote/shared';
import { CurrentStore } from '../../common/current-store.decorator.js';
import { StoreOwnerGuard } from '../../common/store-owner.guard.js';
import { SessionGuard } from '../auth/session.guard.js';
import { toCsv } from './csv.js';
import { FinanceMonthService } from './finance-month.service.js';

// :month 는 YYYY-MM, 연도 2000~2099
function parseMonth(month: string): string {
  if (!/^(20\d{2})-(0[1-9]|1[0-2])$/.test(month)) throw new BadRequestException('달을 골라 주세요.');
  return month;
}

@Controller('stores/:storeId/finance')
@UseGuards(SessionGuard, StoreOwnerGuard)
export class FinanceMonthController {
  constructor(private readonly months: FinanceMonthService) {}

  @Get('overview')
  overview(@CurrentStore() store: Store): Promise<FinanceOverview> {
    return this.months.overview(store.id);
  }

  @Get('months/:month')
  month(@CurrentStore() store: Store, @Param('month') month: string): Promise<FinanceMonth> {
    return this.months.month(store.id, parseMonth(month));
  }

  @Get('months/:month/expenses')
  expenses(@CurrentStore() store: Store, @Param('month') month: string): Promise<MonthExpenses> {
    return this.months.expenses(store.id, parseMonth(month));
  }

  @Get('months/:month/export')
  async export(
    @CurrentStore() store: Store,
    @Param('month') month: string,
    @Res({ passthrough: true }) res: { setHeader(name: string, value: string): void },
  ): Promise<string> {
    const key = parseMonth(month);
    const csv = toCsv(await this.months.month(store.id, key));
    // 헤더는 검증 뒤에 설정 (400 응답이 JSON 으로 나가도록)
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(`손익-${key}.csv`)}`);
    return csv;
  }
}
