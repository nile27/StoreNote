import { BadRequestException, Controller, Get, Param, UseGuards } from '@nestjs/common';
import type { Store } from '@prisma/client';
import type { ScheduleDashboard, ScheduleDay } from '@gagenote/shared';
import { CurrentStore } from '../../common/current-store.decorator.js';
import { StoreOwnerGuard } from '../../common/store-owner.guard.js';
import { SessionGuard } from '../auth/session.guard.js';
import { ScheduleService } from './schedule.service.js';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

// YYYY-MM-DD 형식이고 실제 있는 날짜인지 확인 (2026-02-30 거부)
function isValidDate(text: string): boolean {
  if (!DATE_PATTERN.test(text)) return false;
  const date = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === text;
}

@Controller('stores/:storeId/schedule')
@UseGuards(SessionGuard, StoreOwnerGuard)
export class ScheduleController {
  constructor(private readonly schedule: ScheduleService) {}

  @Get('dashboard')
  dashboard(@CurrentStore() store: Store): Promise<ScheduleDashboard> {
    return this.schedule.dashboard(store.id);
  }

  @Get('days/:date')
  day(@CurrentStore() store: Store, @Param('date') date: string): Promise<ScheduleDay> {
    if (!isValidDate(date)) throw new BadRequestException('date 는 YYYY-MM-DD 형식이어야 해요.');
    return this.schedule.day(store.id, date);
  }
}
