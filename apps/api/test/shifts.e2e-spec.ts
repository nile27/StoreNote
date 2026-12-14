// 근무 추가·수정·삭제, 같은 직원 시간 겹침 409 API e2e (명세 03-2, REQ-SCH-01-04·05·09)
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
const UID_A = 'shifts-e2e-owner-a';
const UID_B = 'shifts-e2e-owner-b';
const MISSING_ID = '00000000-0000-4000-8000-000000000000';
const CONFLICT_MESSAGE = '다른 곳에서 먼저 바뀌었어요. 최신 내용으로 다시 불러왔어요.';
const OVERLAP_MESSAGE = '이 직원은 그 시간에 이미 근무가 있어요.';

// 2026-12-16(수) 01:00 KST. UTC 로는 12-15 라 Asia/Seoul 기준이 아니면 어긋남
const NOW = new Date('2026-12-15T16:00:00Z');
const TODAY = '2026-12-16';
const YESTERDAY = '2026-12-15';
const TOMORROW = '2026-12-17';
const NEXT_MONDAY = '2026-12-21';
const MON = 1;
const TUE = 2;
const WED = 3;

const d = (s: string) => new Date(`${s}T00:00:00Z`);
const iso = (v: Date | null | undefined) => (v ? v.toISOString().slice(0, 10) : null);

describe('근무 API (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let ownerA: string;
  let ownerB: string;
  let cookieA: string;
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
    ({ ownerId: ownerB } = await createOwnerWithSession(UID_B));
  });

  beforeEach(async () => {
    await prisma.store.deleteMany({ where: { ownerId: { in: [ownerA, ownerB] } } });
    storeA = (await prisma.store.create({ data: { ownerId: ownerA, name: '내 매장' } })).id;
    storeB = (await prisma.store.create({ data: { ownerId: ownerB, name: '남의 매장' } })).id;
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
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
  const mkShift = (
    staffId: string,
    weekday: number,
    startMinute: number,
    endMinute: number,
    effectiveFrom = '2026-12-01',
    extra: { effectiveTo?: string | null; version?: number } = {},
  ) =>
    prisma.shift.create({
      data: {
        staffId,
        weekday,
        startMinute,
        endMinute,
        effectiveFrom: d(effectiveFrom),
        effectiveTo: extra.effectiveTo ? d(extra.effectiveTo) : null,
        ...(extra.version ? { version: extra.version } : {}),
      },
    });
  const shiftCount = (storeId: string) => prisma.shift.count({ where: { staff: { storeId } } });
  const post = (storeId: string, body: Record<string, unknown>) =>
    http().post(`/api/stores/${storeId}/shifts`).set('Cookie', cookieA).send(body);
  const patch = (storeId: string, shiftId: string, body: Record<string, unknown>) =>
    http().patch(`/api/stores/${storeId}/shifts/${shiftId}`).set('Cookie', cookieA).send(body);
  const del = (storeId: string, shiftId: string) =>
    http().delete(`/api/stores/${storeId}/shifts/${shiftId}`).set('Cookie', cookieA);

  // 성공 기준 1
  describe('1. 인증·소유', () => {
    it('로그인 안 함: shifts API 전부 401, 변경 없음', async () => {
      const s = await mkStaff(storeA, '김민지');
      const sh = await mkShift(s.id, MON, 600, 900);
      const body = { staffId: s.id, weekdays: [MON], startMinute: 600, endMinute: 900, effectiveFrom: TODAY };

      await http().get(`/api/stores/${storeA}/shifts`).expect(401);
      await http().post(`/api/stores/${storeA}/shifts`).send(body).expect(401);
      await http()
        .patch(`/api/stores/${storeA}/shifts/${sh.id}`)
        .send({ staffId: s.id, weekday: MON, startMinute: 660, endMinute: 900, effectiveFrom: TODAY, version: 1 })
        .expect(401);
      await http().delete(`/api/stores/${storeA}/shifts/${sh.id}`).expect(401);

      expect(await shiftCount(storeA)).toBe(1);
      const saved = await prisma.shift.findUnique({ where: { id: sh.id } });
      expect(saved?.effectiveTo).toBeNull();
      expect(saved?.startMinute).toBe(600);
    });

    it('남의 매장 storeId: GET·POST·PATCH·DELETE 전부 404, 생성·변경 없음', async () => {
      const s = await mkStaff(storeB, '남의 직원');
      const sh = await mkShift(s.id, MON, 600, 900);

      const g = await http().get(`/api/stores/${storeB}/shifts`).set('Cookie', cookieA).expect(404);
      expect(g.body.code).toBe('NOT_FOUND');
      await post(storeB, {
        staffId: s.id,
        weekdays: [TUE],
        startMinute: 600,
        endMinute: 900,
        effectiveFrom: TODAY,
      }).expect(404);
      await patch(storeB, sh.id, {
        staffId: s.id,
        weekday: MON,
        startMinute: 660,
        endMinute: 900,
        effectiveFrom: TODAY,
        version: 1,
      }).expect(404);
      await del(storeB, sh.id).expect(404);

      expect(await shiftCount(storeB)).toBe(1);
      const saved = await prisma.shift.findUnique({ where: { id: sh.id } });
      expect(saved?.effectiveTo).toBeNull();
      expect(saved?.startMinute).toBe(600);
    });

    it('다른 매장 staffId 로 POST: 404, 생성 0', async () => {
      const other = await mkStaff(storeB, '남의 직원');

      const res = await post(storeA, {
        staffId: other.id,
        weekdays: [MON],
        startMinute: 600,
        endMinute: 900,
        effectiveFrom: TODAY,
      }).expect(404);

      expect(res.body.code).toBe('NOT_FOUND');
      expect(await prisma.shift.count()).toBe(0);
    });

    it('삭제된 직원(endedOn) staffId 로 POST: 404, 생성 0', async () => {
      const ended = await mkStaff(storeA, '퇴사', { endedOn: d('2026-12-01') });

      const res = await post(storeA, {
        staffId: ended.id,
        weekdays: [MON],
        startMinute: 600,
        endMinute: 900,
        effectiveFrom: TODAY,
      }).expect(404);

      expect(res.body.code).toBe('NOT_FOUND');
      expect(await shiftCount(storeA)).toBe(0);
    });
  });

  // 성공 기준 2
  it('2. POST 월·수 10:00~15:00 오늘부터: 201, 2줄(weekday 1, 3), version 1, effectiveFrom 오늘', async () => {
    const s = await mkStaff(storeA, '김민지');

    const res = await post(storeA, {
      staffId: s.id,
      weekdays: [MON, WED],
      startMinute: 600,
      endMinute: 900,
      effectiveFrom: TODAY,
    }).expect(201);

    expect(res.body).toHaveLength(2);
    expect(res.body.map((x: { weekday: number }) => x.weekday).sort()).toEqual([MON, WED]);
    for (const item of res.body) {
      expect(item).toEqual({
        id: expect.any(String),
        staffId: s.id,
        weekday: expect.any(Number),
        startMinute: 600,
        endMinute: 900,
        effectiveFrom: TODAY,
        version: 1,
      });
    }
    const rows = await prisma.shift.findMany({ where: { staffId: s.id } });
    expect(rows).toHaveLength(2);
    for (const r of rows) {
      expect(iso(r.effectiveFrom)).toBe(TODAY);
      expect(r.effectiveTo).toBeNull();
      expect(r.version).toBe(1);
    }
  });

  // 성공 기준 3
  describe('3. POST 400', () => {
    const base = { weekdays: [MON], startMinute: 600, endMinute: 900, effectiveFrom: TODAY };
    it.each<[string, Record<string, unknown>]>([
      ['요일 빈 배열', { ...base, weekdays: [] }],
      ['15분 단위(600→615)', { ...base, endMinute: 615 }],
      ['종료 = 시작', { ...base, endMinute: 600 }],
      ['종료 < 시작', { ...base, startMinute: 900, endMinute: 600 }],
      ['1440 초과', { ...base, endMinute: 1470 }],
      ['어제 날짜', { ...base, effectiveFrom: YESTERDAY }],
      ['잘못된 날짜 2026-02-30', { ...base, effectiveFrom: '2026-02-30' }],
    ])('%s: 400 VALIDATION_FAILED, 생성 0', async (_label, body) => {
      const s = await mkStaff(storeA, '김민지');

      const res = await post(storeA, { staffId: s.id, ...body }).expect(400);

      expect(res.body.code).toBe('VALIDATION_FAILED');
      expect(typeof res.body.message).toBe('string');
      expect(await shiftCount(storeA)).toBe(0);
    });
  });

  // 성공 기준 4
  describe('4. 겹침 409', () => {
    it('월 10~15시 있음 → 월 14~18시 409 CONFLICT, 문구, 생성 0', async () => {
      const s = await mkStaff(storeA, '김민지');
      await mkShift(s.id, MON, 600, 900);

      const res = await post(storeA, {
        staffId: s.id,
        weekdays: [MON],
        startMinute: 840,
        endMinute: 1080,
        effectiveFrom: TODAY,
      }).expect(409);

      expect(res.body.code).toBe('CONFLICT');
      expect(res.body.message).toBe(OVERLAP_MESSAGE);
      expect(await shiftCount(storeA)).toBe(1);
    });

    it('월 10~15시 있음 → 월 15~18시(맞닿음) 201', async () => {
      const s = await mkStaff(storeA, '김민지');
      await mkShift(s.id, MON, 600, 900);

      await post(storeA, {
        staffId: s.id,
        weekdays: [MON],
        startMinute: 900,
        endMinute: 1080,
        effectiveFrom: TODAY,
      }).expect(201);

      expect(await shiftCount(storeA)).toBe(2);
    });

    it('월 10~15시 있음 → 다른 직원 월 10~15시 201', async () => {
      const s = await mkStaff(storeA, '김민지');
      const other = await mkStaff(storeA, '이서준');
      await mkShift(s.id, MON, 600, 900);

      await post(storeA, {
        staffId: other.id,
        weekdays: [MON],
        startMinute: 600,
        endMinute: 900,
        effectiveFrom: TODAY,
      }).expect(201);

      expect(await shiftCount(storeA)).toBe(2);
    });

    it('월 10~15시 있음 → 같은 직원 화 10~15시 201', async () => {
      const s = await mkStaff(storeA, '김민지');
      await mkShift(s.id, MON, 600, 900);

      await post(storeA, {
        staffId: s.id,
        weekdays: [TUE],
        startMinute: 600,
        endMinute: 900,
        effectiveFrom: TODAY,
      }).expect(201);

      expect(await shiftCount(storeA)).toBe(2);
    });

    it('요일 [월, 화] 중 월만 겹쳐도 409, 둘 다 생성 0', async () => {
      const s = await mkStaff(storeA, '김민지');
      await mkShift(s.id, MON, 600, 900);

      const res = await post(storeA, {
        staffId: s.id,
        weekdays: [MON, TUE],
        startMinute: 840,
        endMinute: 1080,
        effectiveFrom: TODAY,
      }).expect(409);

      expect(res.body.message).toBe(OVERLAP_MESSAGE);
      expect(await shiftCount(storeA)).toBe(1);
    });
  });

  // 길이 0 닫힌 줄(effectiveTo = effectiveFrom)은 적용되는 날이 없어 겹침 아님
  describe('4-1. 길이 0 닫힌 줄은 겹침 검사 제외', () => {
    it('내일 시작 월 10~15시 POST → DELETE 204 → 같은 시간 오늘부터 POST 201', async () => {
      const s = await mkStaff(storeA, '김민지');
      const created = await post(storeA, {
        staffId: s.id,
        weekdays: [MON],
        startMinute: 600,
        endMinute: 900,
        effectiveFrom: TOMORROW,
      }).expect(201);
      await del(storeA, created.body[0].id).expect(204);

      await post(storeA, {
        staffId: s.id,
        weekdays: [MON],
        startMinute: 600,
        endMinute: 900,
        effectiveFrom: TODAY,
      }).expect(201);

      expect(await shiftCount(storeA)).toBe(2);
    });

    it('다음 주 월요일 시작 줄을 오늘부터로 PATCH(기존 줄 길이 0) 200, 새 줄 DELETE 뒤 같은 시간 오늘부터 POST 201', async () => {
      const s = await mkStaff(storeA, '김민지');
      const created = await post(storeA, {
        staffId: s.id,
        weekdays: [MON],
        startMinute: 600,
        endMinute: 900,
        effectiveFrom: NEXT_MONDAY,
      }).expect(201);
      const old = created.body[0];

      const patched = await patch(storeA, old.id, {
        staffId: s.id,
        weekday: MON,
        startMinute: 600,
        endMinute: 900,
        effectiveFrom: TODAY,
        version: old.version,
      }).expect(200);
      const closed = await prisma.shift.findUnique({ where: { id: old.id } });
      expect(iso(closed?.effectiveTo)).toBe(NEXT_MONDAY);
      expect(iso(closed?.effectiveFrom)).toBe(NEXT_MONDAY);

      await del(storeA, patched.body.id).expect(204);
      await post(storeA, {
        staffId: s.id,
        weekdays: [MON],
        startMinute: 600,
        endMinute: 900,
        effectiveFrom: TODAY,
      }).expect(201);

      expect(await shiftCount(storeA)).toBe(3);
    });
  });

  // 성공 기준 5
  it('5. GET: 지금 줄만(닫힌 줄 제외), 삭제된 직원 근무 제외, 내 매장만, weekday → startMinute 순', async () => {
    const s = await mkStaff(storeA, '김민지');
    const ended = await mkStaff(storeA, '퇴사', { endedOn: d('2026-12-01') });
    const otherStore = await mkStaff(storeB, '남의 직원');
    const tue = await mkShift(s.id, TUE, 600, 900);
    const monLate = await mkShift(s.id, MON, 840 + 60, 1080);
    const monEarly = await mkShift(s.id, MON, 600, 780);
    await mkShift(s.id, WED, 600, 900, '2026-11-01', { effectiveTo: '2026-12-10' });
    await mkShift(ended.id, MON, 600, 900);
    await mkShift(otherStore.id, MON, 600, 900);

    const res = await http().get(`/api/stores/${storeA}/shifts`).set('Cookie', cookieA).expect(200);

    expect(res.body.map((x: { id: string }) => x.id)).toEqual([monEarly.id, monLate.id, tue.id]);
    expect(res.body[0]).toEqual({
      id: monEarly.id,
      staffId: s.id,
      weekday: MON,
      startMinute: 600,
      endMinute: 780,
      effectiveFrom: '2026-12-01',
      version: 1,
    });
  });

  // 성공 기준 6
  describe('6. PATCH', () => {
    it('월 10~15시 → 월 12~16시, 다음 주 월요일부터: 200, 기존 줄 닫힘·내용 그대로, 새 줄 version 1, GET 에는 새 줄만', async () => {
      const s = await mkStaff(storeA, '김민지');
      const old = await mkShift(s.id, MON, 600, 900);

      const res = await patch(storeA, old.id, {
        staffId: s.id,
        weekday: MON,
        startMinute: 720,
        endMinute: 960,
        effectiveFrom: NEXT_MONDAY,
        version: 1,
      }).expect(200);

      expect(res.body).toEqual({
        id: expect.any(String),
        staffId: s.id,
        weekday: MON,
        startMinute: 720,
        endMinute: 960,
        effectiveFrom: NEXT_MONDAY,
        version: 1,
      });
      expect(res.body.id).not.toBe(old.id);
      const closed = await prisma.shift.findUnique({ where: { id: old.id } });
      expect(iso(closed?.effectiveTo)).toBe(NEXT_MONDAY);
      expect(closed?.startMinute).toBe(600);
      expect(closed?.endMinute).toBe(900);
      expect(iso(closed?.effectiveFrom)).toBe('2026-12-01');
      expect(await shiftCount(storeA)).toBe(2);

      const list = await http().get(`/api/stores/${storeA}/shifts`).set('Cookie', cookieA).expect(200);
      expect(list.body.map((x: { id: string }) => x.id)).toEqual([res.body.id]);
    });

    it('새 effectiveFrom 이 기존 effectiveFrom 보다 앞: effectiveTo = 기존 effectiveFrom', async () => {
      const s = await mkStaff(storeA, '김민지');
      const old = await mkShift(s.id, MON, 600, 900, '2026-12-28');

      await patch(storeA, old.id, {
        staffId: s.id,
        weekday: MON,
        startMinute: 720,
        endMinute: 960,
        effectiveFrom: TODAY,
        version: 1,
      }).expect(200);

      const closed = await prisma.shift.findUnique({ where: { id: old.id } });
      expect(iso(closed?.effectiveTo)).toBe('2026-12-28');
    });

    it('옛 version: 409 CONFLICT, 변경 없음', async () => {
      const s = await mkStaff(storeA, '김민지');
      const old = await mkShift(s.id, MON, 600, 900, '2026-12-01', { version: 2 });

      const res = await patch(storeA, old.id, {
        staffId: s.id,
        weekday: MON,
        startMinute: 720,
        endMinute: 960,
        effectiveFrom: NEXT_MONDAY,
        version: 1,
      }).expect(409);

      expect(res.body.code).toBe('CONFLICT');
      expect(res.body.message).toBe(CONFLICT_MESSAGE);
      expect(await shiftCount(storeA)).toBe(1);
      const saved = await prisma.shift.findUnique({ where: { id: old.id } });
      expect(saved?.effectiveTo).toBeNull();
      expect(saved?.startMinute).toBe(600);
    });

    it('수정 결과가 같은 직원 다른 근무와 겹침: 409 겹침 문구, 변경 없음', async () => {
      const s = await mkStaff(storeA, '김민지');
      await mkShift(s.id, MON, 600, 900);
      const tue = await mkShift(s.id, TUE, 600, 900);

      const res = await patch(storeA, tue.id, {
        staffId: s.id,
        weekday: MON,
        startMinute: 720,
        endMinute: 960,
        effectiveFrom: TODAY,
        version: 1,
      }).expect(409);

      expect(res.body.code).toBe('CONFLICT');
      expect(res.body.message).toBe(OVERLAP_MESSAGE);
      expect(await shiftCount(storeA)).toBe(2);
      const saved = await prisma.shift.findUnique({ where: { id: tue.id } });
      expect(saved?.effectiveTo).toBeNull();
      expect(saved?.weekday).toBe(TUE);
    });

    it('시간만 줄여 자기 자신과 겹치는 수정: 자기 자신은 제외, 200', async () => {
      const s = await mkStaff(storeA, '김민지');
      const old = await mkShift(s.id, MON, 600, 900);

      await patch(storeA, old.id, {
        staffId: s.id,
        weekday: MON,
        startMinute: 600,
        endMinute: 840,
        effectiveFrom: TODAY,
        version: 1,
      }).expect(200);

      expect(await shiftCount(storeA)).toBe(2);
    });

    it('닫힌 줄 PATCH: 404, 변경 없음', async () => {
      const s = await mkStaff(storeA, '김민지');
      const closed = await mkShift(s.id, MON, 600, 900, '2026-11-01', { effectiveTo: '2026-12-10' });

      const res = await patch(storeA, closed.id, {
        staffId: s.id,
        weekday: MON,
        startMinute: 720,
        endMinute: 960,
        effectiveFrom: TODAY,
        version: 1,
      }).expect(404);

      expect(res.body.code).toBe('NOT_FOUND');
      expect(await shiftCount(storeA)).toBe(1);
    });

    it('없는 id: 404 NOT_FOUND', async () => {
      const s = await mkStaff(storeA, '김민지');
      const res = await patch(storeA, MISSING_ID, {
        staffId: s.id,
        weekday: MON,
        startMinute: 720,
        endMinute: 960,
        effectiveFrom: TODAY,
        version: 1,
      }).expect(404);
      expect(res.body.code).toBe('NOT_FOUND');
    });
  });

  // 성공 기준 7
  describe('7. DELETE', () => {
    it('204, 행 남고 effectiveTo = 오늘, GET 에서 빠짐', async () => {
      const s = await mkStaff(storeA, '김민지');
      const sh = await mkShift(s.id, MON, 600, 900);

      await del(storeA, sh.id).expect(204);

      const saved = await prisma.shift.findUnique({ where: { id: sh.id } });
      expect(saved).not.toBeNull();
      expect(iso(saved?.effectiveTo)).toBe(TODAY);
      expect(saved?.startMinute).toBe(600);
      const list = await http().get(`/api/stores/${storeA}/shifts`).set('Cookie', cookieA).expect(200);
      expect(list.body).toEqual([]);
    });

    it('내일 시작 줄 DELETE: effectiveTo = 그 줄의 effectiveFrom', async () => {
      const s = await mkStaff(storeA, '김민지');
      const sh = await mkShift(s.id, MON, 600, 900, TOMORROW);

      await del(storeA, sh.id).expect(204);

      const saved = await prisma.shift.findUnique({ where: { id: sh.id } });
      expect(iso(saved?.effectiveTo)).toBe(TOMORROW);
    });

    it('다시 DELETE: 404, effectiveTo 그대로', async () => {
      const s = await mkStaff(storeA, '김민지');
      const sh = await mkShift(s.id, MON, 600, 900);
      await del(storeA, sh.id).expect(204);

      const res = await del(storeA, sh.id).expect(404);

      expect(res.body.code).toBe('NOT_FOUND');
      const saved = await prisma.shift.findUnique({ where: { id: sh.id } });
      expect(iso(saved?.effectiveTo)).toBe(TODAY);
    });

    it('남의 매장 근무를 내 매장 경로로: 404, 변경 없음', async () => {
      const other = await mkStaff(storeB, '남의 직원');
      const sh = await mkShift(other.id, MON, 600, 900);

      const res = await del(storeA, sh.id).expect(404);

      expect(res.body.code).toBe('NOT_FOUND');
      const saved = await prisma.shift.findUnique({ where: { id: sh.id } });
      expect(saved?.effectiveTo).toBeNull();
    });
  });

  // 성공 기준 8
  it('8. 오늘 요일(수) 근무 DELETE 뒤 GET /api/stores todayStaffCount 1 → 0', async () => {
    const s = await mkStaff(storeA, '김민지');
    const sh = await mkShift(s.id, WED, 600, 900);
    const count = async () => {
      const res = await http().get('/api/stores').set('Cookie', cookieA).expect(200);
      return res.body.find((x: { id: string }) => x.id === storeA).todayStaffCount;
    };
    expect(await count()).toBe(1);

    await del(storeA, sh.id).expect(204);

    expect(await count()).toBe(0);
  });
});
