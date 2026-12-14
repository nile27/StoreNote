// 직원 추가·수정·삭제 API e2e (명세 03-1, REQ-SCH-01-01~03)
// 사장님 2명과 Session 을 DB 에 직접 생성, 실제 PostgreSQL 사용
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
import { PrismaService } from './../src/common/prisma.service.js';

const PROVIDER = 'GOOGLE' as const;
const UID_A = 'staff-e2e-owner-a';
const UID_B = 'staff-e2e-owner-b';
const MISSING_ID = '00000000-0000-4000-8000-000000000000';
const CONFLICT_MESSAGE = '다른 곳에서 먼저 바뀌었어요. 최신 내용으로 다시 불러왔어요.';

describe('직원 API (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let ownerA: string;
  let ownerB: string;
  let cookieA: string;
  let cookieB: string;
  let storeA: string;
  let storeB: string;

  async function createOwnerWithSession(providerUserId: string) {
    const owner = await prisma.owner.create({
      data: { provider: PROVIDER, providerUserId, name: providerUserId },
    });
    const sid = randomBytes(32).toString('hex');
    await prisma.session.create({
      data: { id: sid, ownerId: owner.id, expiresAt: new Date(Date.now() + 24 * 3600 * 1000 * 365) },
    });
    return { ownerId: owner.id, cookie: `sid=${sid}` };
  }

  async function cleanup() {
    await prisma.owner.deleteMany({
      where: { provider: PROVIDER, providerUserId: { in: [UID_A, UID_B] } },
    });
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    await cleanup();
    ({ ownerId: ownerA, cookie: cookieA } = await createOwnerWithSession(UID_A));
    ({ ownerId: ownerB, cookie: cookieB } = await createOwnerWithSession(UID_B));
  });

  beforeEach(async () => {
    await prisma.store.deleteMany({ where: { ownerId: { in: [ownerA, ownerB] } } });
    storeA = (await prisma.store.create({ data: { ownerId: ownerA, name: '내 매장' } })).id;
    storeB = (await prisma.store.create({ data: { ownerId: ownerB, name: '남의 매장' } })).id;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  afterAll(async () => {
    await cleanup();
    await app.close();
  });

  const http = () => request(app.getHttpServer());
  const mkStaff = (storeId: string, name: string, extra: Record<string, unknown> = {}) =>
    prisma.staff.create({ data: { storeId, name, hourlyWage: 10000, ...extra } });

  // 성공 기준 1
  describe('1. 인증·소유', () => {
    it('로그인 안 함: staff API 전부 401, 변경 없음', async () => {
      const s = await mkStaff(storeA, '김민지');

      await http().get(`/api/stores/${storeA}/staff`).expect(401);
      await http().post(`/api/stores/${storeA}/staff`).send({ name: '새', hourlyWage: 10000 }).expect(401);
      await http()
        .patch(`/api/stores/${storeA}/staff/${s.id}`)
        .send({ name: '변경', hourlyWage: 20000, version: 1 })
        .expect(401);
      await http().delete(`/api/stores/${storeA}/staff/${s.id}`).expect(401);

      expect(await prisma.staff.count({ where: { storeId: storeA } })).toBe(1);
      const saved = await prisma.staff.findUnique({ where: { id: s.id } });
      expect(saved?.name).toBe('김민지');
      expect(saved?.endedOn).toBeNull();
    });

    it('남의 매장 storeId: GET·POST·PATCH·DELETE 전부 404, 생성·변경 없음', async () => {
      const s = await mkStaff(storeB, '남의 직원');

      const g = await http().get(`/api/stores/${storeB}/staff`).set('Cookie', cookieA).expect(404);
      expect(g.body.code).toBe('NOT_FOUND');
      await http()
        .post(`/api/stores/${storeB}/staff`)
        .set('Cookie', cookieA)
        .send({ name: '침입', hourlyWage: 10000 })
        .expect(404);
      await http()
        .patch(`/api/stores/${storeB}/staff/${s.id}`)
        .set('Cookie', cookieA)
        .send({ name: '탈취', hourlyWage: 1, version: 1 })
        .expect(404);
      await http().delete(`/api/stores/${storeB}/staff/${s.id}`).set('Cookie', cookieA).expect(404);

      expect(await prisma.staff.count({ where: { storeId: storeB } })).toBe(1);
      const saved = await prisma.staff.findUnique({ where: { id: s.id } });
      expect(saved?.name).toBe('남의 직원');
      expect(saved?.endedOn).toBeNull();
    });
  });

  // 성공 기준 2
  it('2. POST: 201, 이름 앞뒤 공백 제거, version 1', async () => {
    const res = await http()
      .post(`/api/stores/${storeA}/staff`)
      .set('Cookie', cookieA)
      .send({ name: ' 김민지 ', hourlyWage: 10500 })
      .expect(201);

    expect(res.body).toEqual({ id: expect.any(String), name: '김민지', hourlyWage: 10500, version: 1 });
    const saved = await prisma.staff.findUnique({ where: { id: res.body.id } });
    expect(saved?.name).toBe('김민지');
    expect(saved?.storeId).toBe(storeA);
    expect(saved?.version).toBe(1);
  });

  // 성공 기준 3
  it.each<[string, Record<string, unknown>]>([
    ['이름 빈 값', { name: '', hourlyWage: 10000 }],
    ['이름 31자', { name: 'ㄱ'.repeat(31), hourlyWage: 10000 }],
    ['시급 없음', { name: '김민지' }],
    ['시급 0', { name: '김민지', hourlyWage: 0 }],
    ['시급 1000001', { name: '김민지', hourlyWage: 1000001 }],
    ['시급 10.5', { name: '김민지', hourlyWage: 10.5 }],
    ['시급 문자열 "10500"', { name: '김민지', hourlyWage: '10500' }],
  ])('3. POST %s: 400 VALIDATION_FAILED, 생성 0', async (_label, body) => {
    const res = await http().post(`/api/stores/${storeA}/staff`).set('Cookie', cookieA).send(body).expect(400);

    expect(res.body.code).toBe('VALIDATION_FAILED');
    expect(typeof res.body.message).toBe('string');
    expect(await prisma.staff.count({ where: { storeId: storeA } })).toBe(0);
  });

  // 성공 기준 4
  it('4. GET: 내 매장 직원만, 만든 순서, endedOn 있는 직원 제외', async () => {
    const first = await mkStaff(storeA, '첫째', { createdAt: new Date('2026-01-01T00:00:00Z') });
    const third = await mkStaff(storeA, '셋째', { createdAt: new Date('2026-03-01T00:00:00Z') });
    const second = await mkStaff(storeA, '둘째', { hourlyWage: 12000, createdAt: new Date('2026-02-01T00:00:00Z') });
    await mkStaff(storeA, '퇴사', { endedOn: new Date('2026-01-01T00:00:00Z') });
    await mkStaff(storeB, '남의 직원');

    const res = await http().get(`/api/stores/${storeA}/staff`).set('Cookie', cookieA).expect(200);

    expect(res.body.map((s: { id: string }) => s.id)).toEqual([first.id, second.id, third.id]);
    expect(res.body[1]).toEqual({ id: second.id, name: '둘째', hourlyWage: 12000, version: 1 });
    expect(res.body.some((s: { name: string }) => s.name === '남의 직원')).toBe(false);
  });

  // 성공 기준 5
  describe('5. PATCH', () => {
    it('맞는 version: 200, 값 변경, version 2', async () => {
      const s = await mkStaff(storeA, '이전');

      const res = await http()
        .patch(`/api/stores/${storeA}/staff/${s.id}`)
        .set('Cookie', cookieA)
        .send({ name: ' 새 이름 ', hourlyWage: 11000, version: 1 })
        .expect(200);

      expect(res.body).toEqual({ id: s.id, name: '새 이름', hourlyWage: 11000, version: 2 });
      const saved = await prisma.staff.findUnique({ where: { id: s.id } });
      expect(saved?.name).toBe('새 이름');
      expect(saved?.hourlyWage).toBe(11000);
      expect(saved?.version).toBe(2);
    });

    it('옛 version: 409 CONFLICT, 값 변경 없음', async () => {
      const s = await mkStaff(storeA, '이전', { version: 2 });

      const res = await http()
        .patch(`/api/stores/${storeA}/staff/${s.id}`)
        .set('Cookie', cookieA)
        .send({ name: '덮어쓰기', hourlyWage: 99999, version: 1 })
        .expect(409);

      expect(res.body.code).toBe('CONFLICT');
      expect(res.body.message).toBe(CONFLICT_MESSAGE);
      const saved = await prisma.staff.findUnique({ where: { id: s.id } });
      expect(saved?.name).toBe('이전');
      expect(saved?.hourlyWage).toBe(10000);
      expect(saved?.version).toBe(2);
    });

    it('같은 version 으로 동시 2건: 성공 1, 409 1, version 2', async () => {
      const s = await mkStaff(storeA, '동시');
      const send = (name: string) =>
        http()
          .patch(`/api/stores/${storeA}/staff/${s.id}`)
          .set('Cookie', cookieA)
          .send({ name, hourlyWage: 10000, version: 1 });

      const results = await Promise.all([send('가'), send('나')]);

      const statuses = results.map((r) => r.status).sort();
      expect(statuses).toEqual([200, 409]);
      const saved = await prisma.staff.findUnique({ where: { id: s.id } });
      expect(saved?.version).toBe(2);
    });

    it('다른 매장 직원: 404, 변경 없음', async () => {
      const other = await mkStaff(storeB, '남의 직원');

      const res = await http()
        .patch(`/api/stores/${storeA}/staff/${other.id}`)
        .set('Cookie', cookieA)
        .send({ name: '탈취', hourlyWage: 1, version: 1 })
        .expect(404);

      expect(res.body.code).toBe('NOT_FOUND');
      const saved = await prisma.staff.findUnique({ where: { id: other.id } });
      expect(saved?.name).toBe('남의 직원');
      expect(saved?.version).toBe(1);
    });

    it('없는 id: 404 NOT_FOUND', async () => {
      const res = await http()
        .patch(`/api/stores/${storeA}/staff/${MISSING_ID}`)
        .set('Cookie', cookieA)
        .send({ name: '없음', hourlyWage: 10000, version: 1 })
        .expect(404);
      expect(res.body.code).toBe('NOT_FOUND');
    });
  });

  // 성공 기준 6
  describe('6. DELETE', () => {
    // 2026-12-16 01:00 KST. UTC 로는 12-15 라 Asia/Seoul 기준이 아니면 어긋남
    const NOW = new Date('2026-12-15T16:00:00Z');
    const TODAY = new Date('2026-12-16T00:00:00Z');

    it('내 직원: 204, 행 남고 endedOn = 오늘(Asia/Seoul), 목록에서 빠짐', async () => {
      const s = await mkStaff(storeA, '김민지');
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(NOW);

      await http().delete(`/api/stores/${storeA}/staff/${s.id}`).set('Cookie', cookieA).expect(204);

      const saved = await prisma.staff.findUnique({ where: { id: s.id } });
      expect(saved).not.toBeNull();
      expect(saved?.endedOn?.toISOString()).toBe(TODAY.toISOString());
      const list = await http().get(`/api/stores/${storeA}/staff`).set('Cookie', cookieA).expect(200);
      expect(list.body).toEqual([]);
    });

    it('이미 삭제한 직원: DELETE·PATCH 404, endedOn 그대로', async () => {
      const ended = new Date('2026-12-01T00:00:00Z');
      const s = await mkStaff(storeA, '퇴사', { endedOn: ended });

      const d = await http().delete(`/api/stores/${storeA}/staff/${s.id}`).set('Cookie', cookieA).expect(404);
      expect(d.body.code).toBe('NOT_FOUND');
      const p = await http()
        .patch(`/api/stores/${storeA}/staff/${s.id}`)
        .set('Cookie', cookieA)
        .send({ name: '복구', hourlyWage: 10000, version: 1 })
        .expect(404);
      expect(p.body.code).toBe('NOT_FOUND');

      const saved = await prisma.staff.findUnique({ where: { id: s.id } });
      expect(saved?.endedOn?.toISOString()).toBe(ended.toISOString());
      expect(saved?.name).toBe('퇴사');
    });

    it('삭제 직후 같은 직원 다시 DELETE: 404', async () => {
      const s = await mkStaff(storeA, '김민지');
      await http().delete(`/api/stores/${storeA}/staff/${s.id}`).set('Cookie', cookieA).expect(204);
      await http().delete(`/api/stores/${storeA}/staff/${s.id}`).set('Cookie', cookieA).expect(404);
    });

    it('다른 매장 직원: 404, 변경 없음', async () => {
      const other = await mkStaff(storeB, '남의 직원');

      const res = await http().delete(`/api/stores/${storeA}/staff/${other.id}`).set('Cookie', cookieA).expect(404);

      expect(res.body.code).toBe('NOT_FOUND');
      const saved = await prisma.staff.findUnique({ where: { id: other.id } });
      expect(saved?.endedOn).toBeNull();
    });
  });
});
