import { Injectable } from '@nestjs/common';

export type GoogleUserInfo = { sub: string; email: string | null; name: string | null };

// Google OAuth 엔드포인트 직접 호출. 환경변수는 호출 시점에 읽음
@Injectable()
export class GoogleClient {
  async exchangeCode(code: string): Promise<{ accessToken: string }> {
    const res = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: process.env.GOOGLE_CLIENT_ID ?? '',
        client_secret: process.env.GOOGLE_CLIENT_SECRET ?? '',
        redirect_uri: process.env.GOOGLE_REDIRECT_URI ?? '',
        grant_type: 'authorization_code',
      }),
    });
    if (!res.ok) throw new Error(`token exchange failed: ${res.status}`);
    const body = (await res.json()) as { access_token?: string };
    if (!body.access_token) throw new Error('token exchange failed: no access_token');
    return { accessToken: body.access_token };
  }

  async getUserInfo(accessToken: string): Promise<GoogleUserInfo> {
    const res = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) throw new Error(`userinfo failed: ${res.status}`);
    const body = (await res.json()) as { sub?: string; email?: string; name?: string };
    if (!body.sub) throw new Error('userinfo failed: no sub');
    return { sub: body.sub, email: body.email ?? null, name: body.name ?? null };
  }
}
