import { Module } from '@nestjs/common';
import { PrismaModule } from './common/prisma.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { StoresModule } from './modules/stores/stores.module.js';
import { StaffModule } from './modules/staff/staff.module.js';
import { ShiftsModule } from './modules/shifts/shifts.module.js';
import { HealthController } from './modules/health/health.controller.js';

@Module({
  imports: [PrismaModule, AuthModule, StoresModule, StaffModule, ShiftsModule],
  controllers: [HealthController],
})
export class AppModule {}
