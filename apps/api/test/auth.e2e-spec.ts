// 구글 로그인·세션·로그아웃 e2e (REQ-ACC-01-01/03/04, AUTH-02~04)
// Google 호출은 GoogleClient mock, DB 는 실제 PostgreSQL
process.env.GOOGLE_CLIENT_ID = 'test-client-id';
process.env.GOOGLE_CLIENT_SECRET = 'test-client-secret';
process.env.GOOGLE_REDIRECT_URI = 'http://localhost:3000/api/auth/google/callback';
process.env.WEB_ORIGIN = 'http://localhost:5173';

import { randomBytes } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { setupApp } from './../src/setup-app.js';
import { GoogleClient } from './../src/modules/auth/google.client.js';
import { PrismaService } from './../src/common/prisma.service.js';

const WEB_ORIGIN = 'http://localhost:5173';
const FAIL_LOCATION = `${WEB_ORIGIN}/login?error=1`;

function setCookies(res: request.Response): string[] {
  const raw = res.headers['set-cookie'] as unknown as string[] | string | undefined;
  if (!raw) return [];
  return Array.isArray(raw) ? raw : [raw];
}

function findCookie(res: request.Response, name: string): string | undefined {
  return setCookies(res).find((c) => c.startsWith(`${name}=`));
}

function cookieValue(setCookie: string): string {
  return setCookie.split(';')[0].split('=').slice(1).join('=');
}

describe('구글 로그인 (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const google = { exchangeCode: vi.fn(), getUserInfo: vi.fn() };
  const createdSubs: string[] = [];

  function newSub(): string {
    const sub = `test-sub-${randomBytes(8).toString('hex')}`;
    createdSubs.push(sub);
    return sub;
  }

  function mockGoogleUser(sub: string) {
    google.exchangeCode.mockResolvedValue({ accessToken: 'access-token' });
    google.getUserInfo.mockResolvedValue({
      sub,
      email: `${sub}@example.com`,
      name: '테스트 사장님',
    });
  }

  // 로그인 시작 → state 확보
  async function startLogin() {
    const res = await request(app.getHttpServer()).get('/api/auth/google');
    const state = new URL(res.headers.location as string).searchParams.get('state') as string;
    const stateCookie = findCookie(res, 'oauth_state') as string;
    return { res, state, stateCookie };
  }

  // 정상 로그인 완료, sid 쿠키 값 반환
  async function login(sub: string) {
    mockGoogleUser(sub);
    const { state, stateCookie } = await startLogin();
    const res = await request(app.getHttpServer())
      .get('/api/auth/google/callback')
      .query({ code: 'good-code', state })
      .set('Cookie', [`oauth_state=${cookieValue(stateCookie)}`]);
    const sid = findCookie(res, 'sid') as string;
    return { res, sid: cookieValue(sid) };
  }

  async function ownerBySub(sub: string) {
    return prisma.owner.findUnique({
      where: { provider_providerUserId: { provider: 'GOOGLE', providerUserId: sub } },
    });
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(GoogleClient)
      .useValue(google)
      .compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = app.get(PrismaService);
  });

  beforeEach(() => {
    google.exchangeCode.mockReset();
    google.getUserInfo.mockReset();
  });

  afterAll(async () => {
    // Owner 삭제 → Session cascade
    await prisma.owner.deleteMany({
      where: { provider: 'GOOGLE', providerUserId: { in: createdSubs } },
    });
    await app.close();
  });

  // 성공 기준 1
  it('1. GET /api/auth/google: 302, Google 인증 주소에 필수 파라미터, oauth_state 쿠키(httpOnly)', async () => {
    const res = await request(app.getHttpServer()).get('/api/auth/google').expect(302);

    const location = new URL(res.headers.location as string);
    expect(location.origin + location.pathname).toBe(
      'https://accounts.google.com/o/oauth2/v2/auth',
    );
    expect(location.searchParams.get('client_id')).toBe('test-client-id');
    expect(location.searchParams.get('redirect_uri')).toBe(
      'http://localhost:3000/api/auth/google/callback',
    );
    expect(location.searchParams.get('response_type')).toBe('code');
    expect(location.searchParams.get('scope')).toBe('openid email profile');
    const state = location.searchParams.get('state');
    expect(state).toBeTruthy();

    const stateCookie = findCookie(res, 'oauth_state');
    expect(stateCookie).toBeDefined();
    expect(stateCookie).toMatch(/HttpOnly/i);
    expect(cookieValue(stateCookie as string)).toBe(state);
  });

  // 성공 기준 2
  it('2. callback 정상: Owner(GOOGLE, sub) 생성, Session 1개, sid 쿠키(httpOnly, Lax), /stores 로 302', async () => {
    const sub = newSub();
    const { res } = await login(sub);

    expect(res.status).toBe(302);
    expect(res.headers.location).toBe(`${WEB_ORIGIN}/stores`);

    const sid = findCookie(res, 'sid');
    expect(sid).toBeDefined();
    expect(sid).toMatch(/HttpOnly/i);
    expect(sid).toMatch(/SameSite=Lax/i);

    const owner = await ownerBySub(sub);
    expect(owner).not.toBeNull();
    expect(owner?.provider).toBe('GOOGLE');
    expect(owner?.providerUserId).toBe(sub);
    expect(await prisma.session.count({ where: { ownerId: owner?.id } })).toBe(1);
  });

  // 성공 기준 3
  it('3. 같은 sub 로 두 번째 로그인: Owner 1개 유지, Session 새로 생성', async () => {
    const sub = newSub();
    await login(sub);
    await login(sub);

    expect(
      await prisma.owner.count({ where: { provider: 'GOOGLE', providerUserId: sub } }),
    ).toBe(1);
    const owner = await ownerBySub(sub);
    expect(await prisma.session.count({ where: { ownerId: owner?.id } })).toBe(2);
  });

  // 성공 기준 4
  it('4-a. state 불일치: /login?error=1 로 302, Session 생성 0', async () => {
    const sub = newSub();
    mockGoogleUser(sub);
    const { stateCookie } = await startLogin();
    const before = await prisma.session.count();

    const res = await request(app.getHttpServer())
      .get('/api/auth/google/callback')
      .query({ code: 'good-code', state: 'wrong-state' })
      .set('Cookie', [`oauth_state=${cookieValue(stateCookie)}`])
      .expect(302);

    expect(res.headers.location).toBe(FAIL_LOCATION);
    expect(findCookie(res, 'sid')).toBeUndefined();
    expect(await ownerBySub(sub)).toBeNull();
    expect(await prisma.session.count()).toBe(before);
  });

  it('4-b. state 쿠키 누락: /login?error=1 로 302, Owner·Session 생성 0', async () => {
    const sub = newSub();
    mockGoogleUser(sub);
    const { state } = await startLogin();

    const res = await request(app.getHttpServer())
      .get('/api/auth/google/callback')
      .query({ code: 'good-code', state })
      .expect(302);

    expect(res.headers.location).toBe(FAIL_LOCATION);
    expect(findCookie(res, 'sid')).toBeUndefined();
    expect(await ownerBySub(sub)).toBeNull();
  });

  it('4-c. state 파라미터 누락: /login?error=1 로 302, Owner·Session 생성 0', async () => {
    const sub = newSub();
    mockGoogleUser(sub);
    const { stateCookie } = await startLogin();

    const res = await request(app.getHttpServer())
      .get('/api/auth/google/callback')
      .query({ code: 'good-code' })
      .set('Cookie', [`oauth_state=${cookieValue(stateCookie)}`])
      .expect(302);

    expect(res.headers.location).toBe(FAIL_LOCATION);
    expect(findCookie(res, 'sid')).toBeUndefined();
    expect(await ownerBySub(sub)).toBeNull();
  });

  // 성공 기준 5
  it('5. Google 이 error 파라미터로 반환(사용자 취소): /login?error=1 로 302, Session 생성 0', async () => {
    const sub = newSub();
    mockGoogleUser(sub);
    const { state, stateCookie } = await startLogin();

    const res = await request(app.getHttpServer())
      .get('/api/auth/google/callback')
      .query({ error: 'access_denied', state })
      .set('Cookie', [`oauth_state=${cookieValue(stateCookie)}`])
      .expect(302);

    expect(res.headers.location).toBe(FAIL_LOCATION);
    expect(findCookie(res, 'sid')).toBeUndefined();
    expect(await ownerBySub(sub)).toBeNull();
    expect(google.exchangeCode).not.toHaveBeenCalled();
  });

  // 성공 기준 6
  it('6. 토큰 교환 실패: /login?error=1 로 302, Google 오류 내용 노출 없음, Session 생성 0', async () => {
    const sub = newSub();
    google.exchangeCode.mockRejectedValue(new Error('invalid_grant: SECRET_GOOGLE_DETAIL'));
    const { state, stateCookie } = await startLogin();

    const res = await request(app.getHttpServer())
      .get('/api/auth/google/callback')
      .query({ code: 'bad-code', state })
      .set('Cookie', [`oauth_state=${cookieValue(stateCookie)}`])
      .expect(302);

    expect(res.headers.location).toBe(FAIL_LOCATION);
    expect(res.headers.location).not.toContain('invalid_grant');
    expect(res.headers.location).not.toContain('SECRET_GOOGLE_DETAIL');
    expect(JSON.stringify(res.headers)).not.toContain('SECRET_GOOGLE_DETAIL');
    expect(res.text ?? '').not.toContain('SECRET_GOOGLE_DETAIL');
    expect(findCookie(res, 'sid')).toBeUndefined();
    expect(await ownerBySub(sub)).toBeNull();
  });

  // 성공 기준 7
  describe('7. GET /api/me', () => {
    it('7-a. 쿠키 없음: 401 { code: UNAUTHORIZED, message }', async () => {
      const res = await request(app.getHttpServer()).get('/api/me').expect(401);
      expect(res.body.code).toBe('UNAUTHORIZED');
      expect(typeof res.body.message).toBe('string');
    });

    it('7-b. 유효한 세션: 200 { id, name, email, provider } 만 반환', async () => {
      const sub = newSub();
      const { sid } = await login(sub);
      const owner = await ownerBySub(sub);

      const res = await request(app.getHttpServer())
        .get('/api/me')
        .set('Cookie', [`sid=${sid}`])
        .expect(200);

      expect(res.body).toEqual({
        id: owner?.id,
        name: '테스트 사장님',
        email: `${sub}@example.com`,
        provider: 'GOOGLE',
      });
    });

    it('7-c. 만료된 세션: 401', async () => {
      const sub = newSub();
      const owner = await prisma.owner.create({
        data: { provider: 'GOOGLE', providerUserId: sub, email: null, name: null },
      });
      const expiredId = randomBytes(32).toString('hex');
      await prisma.session.create({
        data: {
          id: expiredId,
          ownerId: owner.id,
          expiresAt: new Date(Date.now() - 60_000),
        },
      });

      const res = await request(app.getHttpServer())
        .get('/api/me')
        .set('Cookie', [`sid=${expiredId}`])
        .expect(401);
      expect(res.body.code).toBe('UNAUTHORIZED');
    });
  });

  // 성공 기준 8
  it('8. POST /api/auth/logout: Session 삭제, sid 쿠키 삭제, 이후 /api/me 401', async () => {
    const sub = newSub();
    const { sid } = await login(sub);
    expect(await prisma.session.findUnique({ where: { id: sid } })).not.toBeNull();

    const res = await request(app.getHttpServer())
      .post('/api/auth/logout')
      .set('Cookie', [`sid=${sid}`]);

    expect(res.status).toBeLessThan(300);
    expect(await prisma.session.findUnique({ where: { id: sid } })).toBeNull();

    // 쿠키 삭제: 빈 값 또는 과거 만료
    const cleared = findCookie(res, 'sid');
    expect(cleared).toBeDefined();
    expect(cleared).toMatch(/^sid=;|Expires=Thu, 01 Jan 1970/i);

    await request(app.getHttpServer())
      .get('/api/me')
      .set('Cookie', [`sid=${sid}`])
      .expect(401);
  });
});
