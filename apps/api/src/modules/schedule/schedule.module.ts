import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { WorkChangesModule } from '../work-changes/work-changes.module.js';
import { ScheduleController } from './schedule.controller.js';
import { ScheduleService } from './schedule.service.js';

@Module({
  imports: [AuthModule, WorkChangesModule],
  controllers: [ScheduleController],
  providers: [ScheduleService],
  exports: [ScheduleService],
})
export class ScheduleModule {}
