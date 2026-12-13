import { randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/prisma.service.js';
import { GoogleClient } from './google.client.js';

export const SESSION_DAYS = 14;

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly google: GoogleClient,
  ) {}

  createState(): string {
    return randomBytes(16).toString('hex');
  }

  // 인증 주소는 GoogleClient(mock 대상)와 무관하게 서비스에서 생성
  buildGoogleAuthUrl(state: string): string {
    const params = new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID ?? '',
      redirect_uri: process.env.GOOGLE_REDIRECT_URI ?? '',
      response_type: 'code',
      scope: 'openid email profile',
      state,
    });
    return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
  }

  // code → Owner upsert → Session 생성. 반환값은 세션 id
  async loginWithGoogle(code: string): Promise<{ sid: string; expiresAt: Date }> {
    const { accessToken } = await this.google.exchangeCode(code);
    const info = await this.google.getUserInfo(accessToken);

    const owner = await this.prisma.owner.upsert({
      where: { provider_providerUserId: { provider: 'GOOGLE', providerUserId: info.sub } },
      create: { provider: 'GOOGLE', providerUserId: info.sub, email: info.email, name: info.name },
      update: { email: info.email, name: info.name },
    });

    return this.createSession(owner.id);
  }

  // 테스트 사장님 upsert → Session 생성 (개발·테스트 전용)
  async loginAsTestOwner() {
    const owner = await this.prisma.owner.upsert({
      where: { provider_providerUserId: { provider: 'GOOGLE', providerUserId: 'test-owner' } },
      create: { provider: 'GOOGLE', providerUserId: 'test-owner', email: null, name: '테스트 사장님' },
      update: {},
    });
    const { sid } = await this.createSession(owner.id);
    return { sid, owner };
  }

  private async createSession(ownerId: string): Promise<{ sid: string; expiresAt: Date }> {
    const sid = randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
    await this.prisma.session.create({ data: { id: sid, ownerId, expiresAt } });
    return { sid, expiresAt };
  }

  // 유효한 세션이면 Owner, 아니면 null
  async findOwnerBySession(sid: string) {
    const session = await this.prisma.session.findUnique({
      where: { id: sid },
      include: { owner: true },
    });
    if (!session || session.expiresAt.getTime() <= Date.now()) return null;
    return session.owner;
  }

  async logout(sid: string): Promise<void> {
    await this.prisma.session.deleteMany({ where: { id: sid } });
  }
}
