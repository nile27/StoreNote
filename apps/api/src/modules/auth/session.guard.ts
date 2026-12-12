import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import { AuthService } from './auth.service.js';

// 쿠키 sid 로 세션 확인 후 request.owner 에 Owner 저장
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(private readonly auth: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request & { owner?: unknown }>();
    const sid = (req.cookies as Record<string, string> | undefined)?.sid;
    const owner = sid ? await this.auth.findOwnerBySession(sid) : null;
    if (!owner) throw new UnauthorizedException('로그인이 필요해요');
    req.owner = owner;
    return true;
  }
}
