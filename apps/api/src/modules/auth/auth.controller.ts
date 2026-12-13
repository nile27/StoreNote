import { Controller, Get, HttpCode, NotFoundException, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import type { Owner } from '@prisma/client';
import type { Me } from '@gagenote/shared';
import { AuthService, SESSION_DAYS } from './auth.service.js';
import { CurrentOwner } from './current-owner.decorator.js';
import { SessionGuard } from './session.guard.js';

const isProd = () => process.env.NODE_ENV === 'production';

@Controller()
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Get('auth/google')
  startGoogle(@Res() res: Response) {
    const state = this.auth.createState();
    res.cookie('oauth_state', state, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      secure: isProd(),
      maxAge: 10 * 60 * 1000,
    });
    res.redirect(302, this.auth.buildGoogleAuthUrl(state));
  }

  @Get('auth/google/callback')
  async googleCallback(
    @Req() req: Request,
    @Res() res: Response,
    @Query('code') code?: string,
    @Query('state') state?: string,
    @Query('error') error?: string,
  ) {
    const webOrigin = process.env.WEB_ORIGIN ?? '';
    const failUrl = `${webOrigin}/login?error=1`;
    const savedState = (req.cookies as Record<string, string> | undefined)?.oauth_state;
    res.clearCookie('oauth_state', { path: '/' });

    if (error || !code || !state || !savedState || state !== savedState) {
      res.redirect(302, failUrl);
      return;
    }

    try {
      const { sid } = await this.auth.loginWithGoogle(code);
      this.setSidCookie(res, sid);
      res.redirect(302, `${webOrigin}/stores`);
    } catch {
      // Google 오류 내용은 노출하지 않음
      res.redirect(302, failUrl);
    }
  }

  // 개발·테스트 전용. 호출 시점에 env 확인, 아니면 404
  @Post('auth/test-login')
  @HttpCode(200)
  async testLogin(@Res({ passthrough: true }) res: Response): Promise<Me> {
    if (process.env.ENABLE_TEST_LOGIN !== '1' || isProd()) throw new NotFoundException();
    const { sid, owner } = await this.auth.loginAsTestOwner();
    this.setSidCookie(res, sid);
    return this.toMe(owner);
  }

  @Get('me')
  @UseGuards(SessionGuard)
  me(@CurrentOwner() owner: Owner): Me {
    return this.toMe(owner);
  }

  private toMe(owner: Owner): Me {
    return { id: owner.id, name: owner.name, email: owner.email, provider: owner.provider };
  }

  private setSidCookie(res: Response, sid: string) {
    res.cookie('sid', sid, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      secure: isProd(),
      maxAge: SESSION_DAYS * 24 * 60 * 60 * 1000,
    });
  }

  @Post('auth/logout')
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const sid = (req.cookies as Record<string, string> | undefined)?.sid;
    if (sid) await this.auth.logout(sid);
    res.clearCookie('sid', { path: '/' });
    return { ok: true };
  }
}
