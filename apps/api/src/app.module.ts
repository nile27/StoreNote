import { Module } from '@nestjs/common';
import { PrismaModule } from './common/prisma.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { StoresModule } from './modules/stores/stores.module.js';
import { HealthController } from './modules/health/health.controller.js';

@Module({
  imports: [PrismaModule, AuthModule, StoresModule],
  controllers: [HealthController],
})
export class AppModule {}
