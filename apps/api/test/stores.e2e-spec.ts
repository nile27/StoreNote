// 매장 목록·추가·수정·삭제·소유 가드 e2e (명세 02-3, REQ-STO-01, STO-01~03)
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
const UID_A = 'stores-e2e-owner-a';
const UID_B = 'stores-e2e-owner-b';
const MISSING_ID = '00000000-0000-4000-8000-000000000000';

describe('매장 API (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let ownerA: string;
  let ownerB: string;
  let cookieA: string;
  let cookieB: string;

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
    // Owner 삭제 시 Session, Store, 하위 데이터 cascade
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
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  afterAll(async () => {
    await cleanup();
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  // 성공 기준 1
  it('1. 로그인 안 함: /api/stores 계열 전부 401', async () => {
    const own = await prisma.store.create({ data: { ownerId: ownerA, name: '내 매장' } });

    await http().get('/api/stores').expect(401);
    await http().post('/api/stores').send({ name: '새 매장' }).expect(401);
    await http().get(`/api/stores/${own.id}`).expect(401);
    await http().patch(`/api/stores/${own.id}`).send({ name: '변경' }).expect(401);
    await http().delete(`/api/stores/${own.id}`).expect(401);

    const after = await prisma.store.findMany({ where: { ownerId: ownerA } });
    expect(after).toHaveLength(1);
    expect(after[0].name).toBe('내 매장');
  });

  // 성공 기준 2
  it('2. POST: 201, 이름 앞뒤 공백 제거 저장, todayStaffCount 0, purchaseNeededCount 0', async () => {
    const res = await http()
      .post('/api/stores')
      .set('Cookie', cookieA)
      .send({ name: '  하루국밥 연남점 ', category: '음식점 · 국밥' })
      .expect(201);

    expect(res.body).toEqual({
      id: expect.any(String),
      name: '하루국밥 연남점',
      category: '음식점 · 국밥',
      todayStaffCount: 0,
      purchaseNeededCount: 0,
    });
    const saved = await prisma.store.findUnique({ where: { id: res.body.id } });
    expect(saved?.name).toBe('하루국밥 연남점');
    expect(saved?.ownerId).toBe(ownerA);
  });

  // 성공 기준 3
  it.each([
    ['빈 문자열', ''],
    ['공백', '   '],
    ['31자', 'ㄱ'.repeat(31)],
  ])('3. POST 이름 %s: 400 VALIDATION_FAILED, 매장 생성 0', async (_label, name) => {
    const res = await http().post('/api/stores').set('Cookie', cookieA).send({ name }).expect(400);

    expect(res.body.code).toBe('VALIDATION_FAILED');
    expect(typeof res.body.message).toBe('string');
    expect(await prisma.store.count({ where: { ownerId: ownerA } })).toBe(0);
  });

  // 성공 기준 4
  it('4. GET /api/stores: 내 매장만, 만든 순서(오래된 것 먼저)', async () => {
    const first = await prisma.store.create({
      data: { ownerId: ownerA, name: '첫째', createdAt: new Date('2026-01-01T00:00:00Z') },
    });
    const third = await prisma.store.create({
      data: { ownerId: ownerA, name: '셋째', createdAt: new Date('2026-03-01T00:00:00Z') },
    });
    const second = await prisma.store.create({
      data: { ownerId: ownerA, name: '둘째', category: '카페', createdAt: new Date('2026-02-01T00:00:00Z') },
    });
    await prisma.store.create({ data: { ownerId: ownerB, name: '남의 매장' } });

    const res = await http().get('/api/stores').set('Cookie', cookieA).expect(200);

    expect(res.body.map((s: { id: string }) => s.id)).toEqual([first.id, second.id, third.id]);
    expect(res.body[1]).toEqual({
      id: second.id,
      name: '둘째',
      category: '카페',
      todayStaffCount: 0,
      purchaseNeededCount: 0,
    });
    expect(res.body.some((s: { name: string }) => s.name === '남의 매장')).toBe(false);
  });

  // 성공 기준 5
  describe('5. PATCH', () => {
    it('내 매장: 200, 이름·업종 변경', async () => {
      const own = await prisma.store.create({ data: { ownerId: ownerA, name: '이전', category: '이전업종' } });

      const res = await http()
        .patch(`/api/stores/${own.id}`)
        .set('Cookie', cookieA)
        .send({ name: ' 새 이름 ', category: '카페' })
        .expect(200);

      expect(res.body).toEqual({ id: own.id, name: '새 이름', category: '카페' });
      const saved = await prisma.store.findUnique({ where: { id: own.id } });
      expect(saved?.name).toBe('새 이름');
      expect(saved?.category).toBe('카페');
    });

    it('다른 사장님 매장: 404 NOT_FOUND, 변경 없음', async () => {
      const other = await prisma.store.create({ data: { ownerId: ownerB, name: '남의 매장', category: '업종' } });

      const res = await http()
        .patch(`/api/stores/${other.id}`)
        .set('Cookie', cookieA)
        .send({ name: '탈취', category: '변경' })
        .expect(404);

      expect(res.body.code).toBe('NOT_FOUND');
      const saved = await prisma.store.findUnique({ where: { id: other.id } });
      expect(saved?.name).toBe('남의 매장');
      expect(saved?.category).toBe('업종');
    });

    it('없는 id: 404 NOT_FOUND', async () => {
      const res = await http()
        .patch(`/api/stores/${MISSING_ID}`)
        .set('Cookie', cookieA)
        .send({ name: '없음' })
        .expect(404);
      expect(res.body.code).toBe('NOT_FOUND');
    });
  });

  // 성공 기준 6
  describe('6. DELETE', () => {
    it('내 매장: 204, 매장과 하위 데이터(Staff, Item) 삭제', async () => {
      const own = await prisma.store.create({ data: { ownerId: ownerA, name: '지울 매장' } });
      const staff = await prisma.staff.create({ data: { storeId: own.id, name: '직원', hourlyWage: 10000 } });
      const item = await prisma.item.create({
        data: { storeId: own.id, name: '품목', unit: '개', baseQty: 5, currentQty: 1 },
      });

      await http().delete(`/api/stores/${own.id}`).set('Cookie', cookieA).expect(204);

      expect(await prisma.store.findUnique({ where: { id: own.id } })).toBeNull();
      expect(await prisma.staff.findUnique({ where: { id: staff.id } })).toBeNull();
      expect(await prisma.item.findUnique({ where: { id: item.id } })).toBeNull();
    });

    it('다른 사장님 매장: 404, 삭제 없음', async () => {
      const other = await prisma.store.create({ data: { ownerId: ownerB, name: '남의 매장' } });
      const staff = await prisma.staff.create({ data: { storeId: other.id, name: '직원', hourlyWage: 10000 } });

      const res = await http().delete(`/api/stores/${other.id}`).set('Cookie', cookieA).expect(404);

      expect(res.body.code).toBe('NOT_FOUND');
      expect(await prisma.store.findUnique({ where: { id: other.id } })).not.toBeNull();
      expect(await prisma.staff.findUnique({ where: { id: staff.id } })).not.toBeNull();
    });
  });

  // 성공 기준 7
  describe('7. GET /api/stores/:storeId', () => {
    it('내 매장: 200 { id, name, category }', async () => {
      const own = await prisma.store.create({ data: { ownerId: ownerA, name: '내 매장', category: '카페' } });

      const res = await http().get(`/api/stores/${own.id}`).set('Cookie', cookieA).expect(200);

      expect(res.body).toEqual({ id: own.id, name: '내 매장', category: '카페' });
    });

    it('남의 매장: 404 NOT_FOUND', async () => {
      const other = await prisma.store.create({ data: { ownerId: ownerB, name: '남의 매장' } });

      const res = await http().get(`/api/stores/${other.id}`).set('Cookie', cookieA).expect(404);

      expect(res.body.code).toBe('NOT_FOUND');
    });
  });

  // 성공 기준 8
  describe('8. 집계', () => {
    // 2026-12-16 01:00 KST (수요일). UTC 로는 12-15 (화요일) 이라 Asia/Seoul 기준이 아니면 어긋남
    const NOW = new Date('2026-12-15T16:00:00Z');
    const TODAY = new Date('2026-12-16T00:00:00Z'); // Date 칸
    const WEDNESDAY = 3;
    const THURSDAY = 4;
    const d = (s: string) => new Date(`${s}T00:00:00Z`);

    async function shift(
      staffId: string,
      weekday: number,
      effectiveFrom: string,
      effectiveTo: string | null = null,
    ) {
      await prisma.shift.create({
        data: {
          staffId,
          weekday,
          startMinute: 600,
          endMinute: 1080,
          effectiveFrom: d(effectiveFrom),
          effectiveTo: effectiveTo ? d(effectiveTo) : null,
        },
      });
    }

    it('todayStaffCount: 결근·퇴사·종료 Shift·다른 요일 제외 후 1, 한 직원의 Shift 여러 줄은 한 명', async () => {
      const store = await prisma.store.create({ data: { ownerId: ownerA, name: '집계 매장' } });
      const mk = (name: string, endedOn: string | null = null) =>
        prisma.staff.create({
          data: { storeId: store.id, name, hourlyWage: 10000, endedOn: endedOn ? d(endedOn) : null },
        });

      const working = await mk('근무');
      const absent = await mk('결근');
      const quit = await mk('퇴사', '2026-12-15');
      const expired = await mk('종료된 근무');
      const otherDay = await mk('목요일만');

      await shift(working.id, WEDNESDAY, '2026-12-01');
      await shift(working.id, WEDNESDAY, '2026-12-01'); // 같은 직원 두 줄
      await shift(absent.id, WEDNESDAY, '2026-12-01');
      await shift(quit.id, WEDNESDAY, '2026-12-01');
      await shift(expired.id, WEDNESDAY, '2026-11-01', '2026-12-10');
      await shift(otherDay.id, THURSDAY, '2026-12-01');
      await prisma.workChange.create({
        data: { staffId: absent.id, workDate: TODAY, minutesDelta: 0, isAbsence: true },
      });

      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(NOW);

      const res = await http().get('/api/stores').set('Cookie', cookieA).expect(200);

      const row = res.body.find((s: { id: string }) => s.id === store.id);
      expect(row.todayStaffCount).toBe(1);
    });

    // 명세 03-1 성공 기준 7: 오늘까지의 기록은 남음 (endedOn = 오늘이면 포함)
    it('todayStaffCount: endedOn = 오늘 직원은 포함, 어제면 제외 → 1', async () => {
      const store = await prisma.store.create({ data: { ownerId: ownerA, name: '퇴사일 매장' } });
      const mk = (name: string, endedOn: string) =>
        prisma.staff.create({ data: { storeId: store.id, name, hourlyWage: 10000, endedOn: d(endedOn) } });
      const today = await mk('오늘 퇴사', '2026-12-16');
      const yesterday = await mk('어제 퇴사', '2026-12-15');
      await shift(today.id, WEDNESDAY, '2026-12-01');
      await shift(yesterday.id, WEDNESDAY, '2026-12-01');

      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(NOW);

      const res = await http().get('/api/stores').set('Cookie', cookieA).expect(200);

      const row = res.body.find((s: { id: string }) => s.id === store.id);
      expect(row.todayStaffCount).toBe(1);
    });

    it('purchaseNeededCount: currentQty < baseQty 2개, 같음 1개, 숨김 1개 → 2', async () => {
      const store = await prisma.store.create({ data: { ownerId: ownerA, name: '재고 매장' } });
      const mk = (name: string, baseQty: number, currentQty: number, hiddenAt: Date | null = null) =>
        prisma.item.create({ data: { storeId: store.id, name, unit: '개', baseQty, currentQty, hiddenAt } });
      await mk('부족1', 10, 3);
      await mk('부족2', 5, 0);
      await mk('같음', 4, 4);
      await mk('숨김', 10, 1, new Date('2026-12-01T00:00:00Z'));

      const res = await http().get('/api/stores').set('Cookie', cookieA).expect(200);

      const row = res.body.find((s: { id: string }) => s.id === store.id);
      expect(row.purchaseNeededCount).toBe(2);
    });
  });
});
