// 테스트 계정 로그인 e2e (개발·테스트 전용, 명세 02-2, AUTH-02)
// 구현은 요청 시점에 env 를 읽으므로 케이스마다 설정·복원
process.env.GOOGLE_CLIENT_ID = 'test-client-id';
process.env.GOOGLE_CLIENT_SECRET = 'test-client-secret';
process.env.GOOGLE_REDIRECT_URI = 'http://localhost:3000/api/auth/google/callback';
process.env.WEB_ORIGIN = 'http://localhost:5173';

import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { setupApp } from './../src/setup-app.js';
import { PrismaService } from './../src/common/prisma.service.js';

const TEST_OWNER = { provider: 'GOOGLE', providerUserId: 'test-owner' } as const;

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

describe('테스트 계정 로그인 (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const saved = {
    enable: process.env.ENABLE_TEST_LOGIN,
    nodeEnv: process.env.NODE_ENV,
  };

  function restoreEnv() {
    if (saved.enable === undefined) delete process.env.ENABLE_TEST_LOGIN;
    else process.env.ENABLE_TEST_LOGIN = saved.enable;
    if (saved.nodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = saved.nodeEnv;
  }

  // 테스트 사장님의 Session 수 (다른 파일의 병렬 실행과 분리)
  async function testSessionCount() {
    return prisma.session.count({ where: { owner: TEST_OWNER } });
  }

  // 공유 Owner 삭제 (Session cascade)
  async function deleteTestOwner() {
    await prisma.owner.deleteMany({ where: TEST_OWNER });
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    await deleteTestOwner();
  });

  beforeEach(() => {
    delete process.env.ENABLE_TEST_LOGIN;
    process.env.NODE_ENV = 'test';
  });

  afterEach(() => {
    restoreEnv();
  });

  afterAll(async () => {
    await deleteTestOwner();
    await app.close();
  });

  // 성공 기준 1
  it('1. ENABLE_TEST_LOGIN 없음: 404 { code: NOT_FOUND, message }, Session 생성 0', async () => {
    const before = await testSessionCount();

    const res = await request(app.getHttpServer()).post('/api/auth/test-login').expect(404);

    expect(res.body.code).toBe('NOT_FOUND');
    expect(typeof res.body.message).toBe('string');
    expect(findCookie(res, 'sid')).toBeUndefined();
    expect(await testSessionCount()).toBe(before);
  });

  // 성공 기준 2
  it('2. ENABLE_TEST_LOGIN=1 + NODE_ENV=production: 404, Session 생성 0', async () => {
    process.env.ENABLE_TEST_LOGIN = '1';
    process.env.NODE_ENV = 'production';
    const before = await testSessionCount();

    const res = await request(app.getHttpServer()).post('/api/auth/test-login').expect(404);

    expect(res.body.code).toBe('NOT_FOUND');
    expect(typeof res.body.message).toBe('string');
    expect(findCookie(res, 'sid')).toBeUndefined();
    expect(await testSessionCount()).toBe(before);
  });

  // 성공 기준 3
  it('3. ENABLE_TEST_LOGIN=1: 200 Me, sid 쿠키(HttpOnly, Lax), 그 쿠키로 /api/me 200 같은 id', async () => {
    process.env.ENABLE_TEST_LOGIN = '1';

    const res = await request(app.getHttpServer()).post('/api/auth/test-login').expect(200);

    expect(res.body).toEqual({
      id: expect.any(String),
      name: '테스트 사장님',
      email: null,
      provider: 'GOOGLE',
    });

    const sid = findCookie(res, 'sid');
    expect(sid).toBeDefined();
    expect(sid).toMatch(/HttpOnly/i);
    expect(sid).toMatch(/SameSite=Lax/i);

    const me = await request(app.getHttpServer())
      .get('/api/me')
      .set('Cookie', [`sid=${cookieValue(sid as string)}`])
      .expect(200);
    expect(me.body.id).toBe(res.body.id);
  });

  // 성공 기준 4
  it('4. 두 번 호출: test-owner Owner 1개 유지, Session 2개', async () => {
    process.env.ENABLE_TEST_LOGIN = '1';
    await deleteTestOwner();

    await request(app.getHttpServer()).post('/api/auth/test-login').expect(200);
    await request(app.getHttpServer()).post('/api/auth/test-login').expect(200);

    expect(await prisma.owner.count({ where: TEST_OWNER })).toBe(1);
    const owner = await prisma.owner.findUnique({
      where: { provider_providerUserId: TEST_OWNER },
    });
    expect(await prisma.session.count({ where: { ownerId: owner?.id } })).toBe(2);
  });
});
