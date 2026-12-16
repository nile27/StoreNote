import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { FinanceModule } from '../finance/finance.module.js';
import { ItemsModule } from '../inventory/items.module.js';
import { ScheduleModule } from '../schedule/schedule.module.js';
import { SchedulesModule } from '../schedules/schedules.module.js';
import { HomeController } from './home.controller.js';
import { HomeService } from './home.service.js';

@Module({
  imports: [AuthModule, FinanceModule, ItemsModule, ScheduleModule, SchedulesModule],
  controllers: [HomeController],
  providers: [HomeService],
})
export class HomeModule {}
