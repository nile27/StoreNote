import { Module } from '@nestjs/common';
import { PrismaModule } from './common/prisma.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { StoresModule } from './modules/stores/stores.module.js';
import { StaffModule } from './modules/staff/staff.module.js';
import { ShiftsModule } from './modules/shifts/shifts.module.js';
import { WorkChangesModule } from './modules/work-changes/work-changes.module.js';
import { ScheduleModule } from './modules/schedule/schedule.module.js';
import { ItemsModule } from './modules/inventory/items.module.js';
import { FinanceModule } from './modules/finance/finance.module.js';
import { SchedulesModule } from './modules/schedules/schedules.module.js';
import { HomeModule } from './modules/home/home.module.js';
import { HealthController } from './modules/health/health.controller.js';

@Module({
  imports: [
    PrismaModule,
    AuthModule,
    StoresModule,
    StaffModule,
    ShiftsModule,
    WorkChangesModule,
    ScheduleModule,
    ItemsModule,
    FinanceModule,
    SchedulesModule,
    HomeModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
