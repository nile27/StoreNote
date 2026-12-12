import { Controller, Get } from '@nestjs/common';

// 서버 동작 확인용. GET /api/health
@Controller('health')
export class HealthController {
  @Get()
  getHealth() {
    return { ok: true };
  }
}
