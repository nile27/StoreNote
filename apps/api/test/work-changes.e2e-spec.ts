// 추가·변경 근무, 결근 API e2e (명세 04-1 기준 3~9, REQ-ATT-01-01~04)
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
const UID_A = 'work-changes-e2e-owner-a';
const UID_B = 'work-changes-e2e-owner-b';
const MISSING_ID = '00000000-0000-4000-8000-000000000000';
const CONFLICT_MESSAGE = '다른 곳에서 먼저 바뀌었어요. 최신 내용으로 다시 불러왔어요.';
const ABSENT_MESSAGE = '이 날은 이미 결근으로 기록돼 있어요.';
const HAS_CHANGE_MESSAGE = '이 날은 이미 추가·변경 근무 기록이 있어요.';
const NO_SHIFT_MESSAGE = '이 날은 근무표에 근무가 없어요.';

// 2026-12-16(수) 01:00 KST
const NOW = new Date('2026-12-15T16:00:00Z');
const WED_PAST = '2026-12-09'; // 수
const WED_TODAY = '2026-12-16'; // 수
const WED_FUTURE = '2026-12-23'; // 수
const THU = '2026-12-17'; // 목, 근무 없음
const WED = 3;
const MON = 1;
const WAGE = 10000;

const d = (s: string) => new Date(`${s}T00:00:00Z`);
const iso = (v: Date) => v.toISOString().slice(0, 10);

type Item = {
  id: string;
  staffId: string;
  staffName: string;
  workDate: string;
  minutesDelta: number;
  isAbsence: boolean;
  memo: string | null;
  version: number;
  minutes: number;
  amount: number;
  staffWeeklyMinutes: number;
};

describe('추가·변경 근무 API (e2e)', () => {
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
  const base = (storeId: string) => `/api/stores/${storeId}/work-changes`;
  const mkStaff = (storeId: string, name: string, extra: Record<string, unknown> = {}) =>
    prisma.staff.create({ data: { storeId, name, hourlyWage: WAGE, ...extra } });
  const mkShift = (staffId: string, weekday: number, startMinute: number, endMinute: number) =>
    prisma.shift.create({
      data: { staffId, weekday, startMinute, endMinute, effectiveFrom: d('2026-12-01'), effectiveTo: null },
    });
  const mkChange = (
    staffId: string,
    workDate: string,
    extra: { minutesDelta?: number; isAbsence?: boolean; memo?: string | null; version?: number } = {},
  ) =>
    prisma.workChange.create({
      data: { staffId, workDate: d(workDate), minutesDelta: extra.minutesDelta ?? 30, ...extra },
    });
  const changeCount = (storeId: string) => prisma.workChange.count({ where: { staff: { storeId } } });
  const post = (storeId: string, body: Record<string, unknown>) =>
    http().post(base(storeId)).set('Cookie', cookieA).send(body);
  const patch = (storeId: string, id: string, body: Record<string, unknown>) =>
    http().patch(`${base(storeId)}/${id}`).set('Cookie', cookieA).send(body);
  const del = (storeId: string, id: string) => http().delete(`${base(storeId)}/${id}`).set('Cookie', cookieA);
  const list = (storeId: string, month: string) =>
    http().get(`${base(storeId)}?month=${month}`).set('Cookie', cookieA);

  // 수 10:00~17:00 (420분) + 월 10:00~15:00 (300분) = 주 720분
  async function staffWithShifts(name = '김민지') {
    const s = await mkStaff(storeA, name);
    await mkShift(s.id, WED, 600, 1020);
    await mkShift(s.id, MON, 600, 900);
    return s;
  }

  // 기준 3
  describe('3. 인증·소유', () => {
    it('로그인 안 함: GET·POST·PATCH·DELETE 전부 401, 변경 없음', async () => {
      const s = await staffWithShifts();
      const c = await mkChange(s.id, WED_TODAY, { minutesDelta: 60 });

      await http().get(`${base(storeA)}?month=2026-12`).expect(401);
      await http().post(base(storeA)).send({ staffId: s.id, workDate: WED_TODAY, minutesDelta: 30 }).expect(401);
      await http()
        .patch(`${base(storeA)}/${c.id}`)
        .send({ staffId: s.id, workDate: WED_TODAY, minutesDelta: 30, isAbsence: false, version: 1 })
        .expect(401);
      await http().delete(`${base(storeA)}/${c.id}`).expect(401);

      expect(await changeCount(storeA)).toBe(1);
      const saved = await prisma.workChange.findUnique({ where: { id: c.id } });
      expect(saved?.minutesDelta).toBe(60);
    });

    it('남의 매장 storeId: GET·POST·PATCH·DELETE 전부 404, 생성·변경 없음', async () => {
      const other = await mkStaff(storeB, '남의 직원');
      const c = await mkChange(other.id, WED_TODAY, { minutesDelta: 60 });

      const g = await list(storeB, '2026-12').expect(404);
      expect(g.body.code).toBe('NOT_FOUND');
      await post(storeB, { staffId: other.id, workDate: WED_TODAY, minutesDelta: 30 }).expect(404);
      await patch(storeB, c.id, {
        staffId: other.id,
        workDate: WED_TODAY,
        minutesDelta: 30,
        isAbsence: false,
        version: 1,
      }).expect(404);
      await del(storeB, c.id).expect(404);

      expect(await changeCount(storeB)).toBe(1);
      const saved = await prisma.workChange.findUnique({ where: { id: c.id } });
      expect(saved?.minutesDelta).toBe(60);
    });

    it('다른 매장 직원 staffId 로 POST: 404, 생성 0', async () => {
      const other = await mkStaff(storeB, '남의 직원');

      const res = await post(storeA, { staffId: other.id, workDate: WED_TODAY, minutesDelta: 30 }).expect(404);

      expect(res.body.code).toBe('NOT_FOUND');
      expect(await prisma.workChange.count()).toBe(0);
    });

    it('삭제된 직원(endedOn) staffId 로 POST: 404, 생성 0', async () => {
      const ended = await mkStaff(storeA, '퇴사', { endedOn: d('2026-12-01') });

      const res = await post(storeA, { staffId: ended.id, workDate: WED_TODAY, minutesDelta: 30 }).expect(404);

      expect(res.body.code).toBe('NOT_FOUND');
      expect(await changeCount(storeA)).toBe(0);
    });
  });

  // 기준 4
  describe('4. POST ± 기록', () => {
    it('+90: 201, minutes 90, amount floor(90 × 시급 / 60), staffWeeklyMinutes 근무표 기준, DB 저장', async () => {
      const s = await staffWithShifts();

      const res = await post(storeA, { staffId: s.id, workDate: WED_TODAY, minutesDelta: 90, memo: '마감 도움' }).expect(201);

      expect(res.body).toEqual({
        id: expect.any(String),
        staffId: s.id,
        staffName: '김민지',
        workDate: WED_TODAY,
        minutesDelta: 90,
        isAbsence: false,
        memo: '마감 도움',
        version: 1,
        minutes: 90,
        amount: Math.floor((90 * WAGE) / 60),
        staffWeeklyMinutes: 720,
      });
      expect(res.body.amount).toBe(15000);
      const rows = await prisma.workChange.findMany({ where: { staffId: s.id } });
      expect(rows).toHaveLength(1);
      expect(iso(rows[0].workDate)).toBe(WED_TODAY);
      expect(rows[0].isAbsence).toBe(false);
    });

    it('−30: minutes −30, amount −5000', async () => {
      const s = await staffWithShifts();

      const res = await post(storeA, { staffId: s.id, workDate: WED_TODAY, minutesDelta: -30 }).expect(201);

      expect(res.body.minutes).toBe(-30);
      expect(res.body.amount).toBe(-5000);
      expect(res.body.memo).toBeNull();
    });

    it('금액 소수 버림: 시급 10,001 × ±30분 → ±5,000 (부호 × floor)', async () => {
      const odd = await mkStaff(storeA, '홀수', { hourlyWage: 10001 });

      const plus = await post(storeA, { staffId: odd.id, workDate: WED_TODAY, minutesDelta: 30 }).expect(201);
      expect(plus.body.amount).toBe(5000);

      const minus = await post(storeA, { staffId: odd.id, workDate: WED_FUTURE, minutesDelta: -30 }).expect(201);
      expect(minus.body.amount).toBe(-5000);
    });

    it('지난 날·미래 날 모두 201', async () => {
      const s = await staffWithShifts();

      await post(storeA, { staffId: s.id, workDate: WED_PAST, minutesDelta: 60 }).expect(201);
      await post(storeA, { staffId: s.id, workDate: WED_FUTURE, minutesDelta: 60 }).expect(201);

      expect(await changeCount(storeA)).toBe(2);
    });

    it('같은 직원·같은 날 ± 기록 여러 건: 201', async () => {
      const s = await staffWithShifts();

      await post(storeA, { staffId: s.id, workDate: WED_TODAY, minutesDelta: 60 }).expect(201);
      await post(storeA, { staffId: s.id, workDate: WED_TODAY, minutesDelta: -30 }).expect(201);

      expect(await changeCount(storeA)).toBe(2);
    });

    it.each<[string, Record<string, unknown>]>([
      ['0분', { workDate: WED_TODAY, minutesDelta: 0 }],
      ['15분 단위', { workDate: WED_TODAY, minutesDelta: 15 }],
      ['1470분', { workDate: WED_TODAY, minutesDelta: 1470 }],
      ['잘못된 날짜 2026-02-30', { workDate: '2026-02-30', minutesDelta: 30 }],
      ['메모 101자', { workDate: WED_TODAY, minutesDelta: 30, memo: 'a'.repeat(101) }],
    ])('%s: 400 VALIDATION_FAILED, 생성 0', async (_label, body) => {
      const s = await staffWithShifts();

      const res = await post(storeA, { staffId: s.id, ...body }).expect(400);

      expect(res.body.code).toBe('VALIDATION_FAILED');
      expect(await changeCount(storeA)).toBe(0);
    });
  });

  // 기준 5
  describe('5. POST 결근', () => {
    it('그날 근무 7시간: 201, minutesDelta 0, isAbsence, minutes −420, amount −(7 × 시급)', async () => {
      const s = await staffWithShifts();

      const res = await post(storeA, { staffId: s.id, workDate: WED_TODAY, isAbsence: true }).expect(201);

      expect(res.body).toMatchObject({
        staffId: s.id,
        workDate: WED_TODAY,
        minutesDelta: 0,
        isAbsence: true,
        minutes: -420,
        amount: -7 * WAGE,
        staffWeeklyMinutes: 720,
        version: 1,
      });
      const rows = await prisma.workChange.findMany({ where: { staffId: s.id } });
      expect(rows).toHaveLength(1);
      expect(rows[0].isAbsence).toBe(true);
      expect(rows[0].minutesDelta).toBe(0);
    });

    it('결근 본문의 minutesDelta 는 무시하고 0 저장', async () => {
      const s = await staffWithShifts();

      const res = await post(storeA, { staffId: s.id, workDate: WED_TODAY, isAbsence: true, minutesDelta: 60 }).expect(201);

      expect(res.body.minutesDelta).toBe(0);
      expect(res.body.minutes).toBe(-420);
    });

    it('근무 없는 날(목) 결근: 400, 문구, 생성 0', async () => {
      const s = await staffWithShifts();

      const res = await post(storeA, { staffId: s.id, workDate: THU, isAbsence: true }).expect(400);

      expect(res.body.message).toBe(NO_SHIFT_MESSAGE);
      expect(await changeCount(storeA)).toBe(0);
    });

    it('적용 시작 전 날(근무 effectiveFrom 이전) 결근: 400', async () => {
      const s = await staffWithShifts();

      await post(storeA, { staffId: s.id, workDate: '2026-11-25', isAbsence: true }).expect(400);

      expect(await changeCount(storeA)).toBe(0);
    });

    it('결근 minutes 는 읽을 때 근무표로 계산: 근무 수정 후 GET 값 변경', async () => {
      const s = await staffWithShifts();
      await post(storeA, { staffId: s.id, workDate: WED_FUTURE, isAbsence: true }).expect(201);
      await prisma.shift.updateMany({ where: { staffId: s.id, weekday: WED }, data: { endMinute: 840 } });

      const res = await list(storeA, '2026-12').expect(200);

      expect(res.body[0].minutes).toBe(-240);
      expect(res.body[0].amount).toBe(-40000);
    });
  });

  // 기준 6
  describe('6. 결근 중복·혼합 409', () => {
    it('결근한 날 같은 직원 ± POST: 409 결근 문구, 생성 0 추가', async () => {
      const s = await staffWithShifts();
      await post(storeA, { staffId: s.id, workDate: WED_TODAY, isAbsence: true }).expect(201);

      const res = await post(storeA, { staffId: s.id, workDate: WED_TODAY, minutesDelta: 30 }).expect(409);

      expect(res.body.code).toBe('CONFLICT');
      expect(res.body.message).toBe(ABSENT_MESSAGE);
      expect(await changeCount(storeA)).toBe(1);
    });

    it('결근 다시 POST: 409 결근 문구, 생성 0 추가', async () => {
      const s = await staffWithShifts();
      await post(storeA, { staffId: s.id, workDate: WED_TODAY, isAbsence: true }).expect(201);

      const res = await post(storeA, { staffId: s.id, workDate: WED_TODAY, isAbsence: true }).expect(409);

      expect(res.body.message).toBe(ABSENT_MESSAGE);
      expect(await changeCount(storeA)).toBe(1);
    });

    it('± 있는 날 결근 POST: 409 추가·변경 문구, 생성 0 추가', async () => {
      const s = await staffWithShifts();
      await post(storeA, { staffId: s.id, workDate: WED_TODAY, minutesDelta: 60 }).expect(201);

      const res = await post(storeA, { staffId: s.id, workDate: WED_TODAY, isAbsence: true }).expect(409);

      expect(res.body.code).toBe('CONFLICT');
      expect(res.body.message).toBe(HAS_CHANGE_MESSAGE);
      expect(await changeCount(storeA)).toBe(1);
    });

    it('다른 직원은 같은 날 결근·± 모두 201', async () => {
      const s = await staffWithShifts();
      const other = await staffWithShifts('이서준');
      await post(storeA, { staffId: s.id, workDate: WED_TODAY, isAbsence: true }).expect(201);

      await post(storeA, { staffId: other.id, workDate: WED_TODAY, minutesDelta: 30 }).expect(201);
      await post(storeA, { staffId: other.id, workDate: WED_FUTURE, isAbsence: true }).expect(201);

      expect(await changeCount(storeA)).toBe(3);
    });
  });

  // 기준 7
  describe('7. GET ?month=', () => {
    it('그 달만, workDate → createdAt 순, 퇴사 직원 기록 포함', async () => {
      const s = await staffWithShifts();
      const ended = await mkStaff(storeA, '퇴사', { endedOn: d('2026-12-05') });
      await mkChange(s.id, '2026-11-30', { minutesDelta: 30 });
      await mkChange(s.id, '2027-01-01', { minutesDelta: 30 });
      const late = await mkChange(s.id, '2026-12-20', { minutesDelta: 60 });
      const early = await mkChange(s.id, '2026-12-03', { minutesDelta: 30 });
      const endedRec = await mkChange(ended.id, '2026-12-03', { minutesDelta: -60, memo: '조퇴' });
      const sameDayFirst = await mkChange(s.id, '2026-12-10', { minutesDelta: 30 });
      const sameDaySecond = await mkChange(s.id, '2026-12-10', { minutesDelta: 60 });

      const res = await list(storeA, '2026-12').expect(200);

      expect(res.body.map((x: Item) => x.id)).toEqual([
        early.id,
        endedRec.id,
        sameDayFirst.id,
        sameDaySecond.id,
        late.id,
      ]);
      const endedItem = res.body.find((x: Item) => x.id === endedRec.id) as Item;
      expect(endedItem).toMatchObject({
        staffName: '퇴사',
        minutesDelta: -60,
        minutes: -60,
        amount: -10000,
        memo: '조퇴',
        workDate: '2026-12-03',
      });
    });

    it('남의 매장 기록은 내 목록에 안 나옴, 기록 없으면 빈 배열', async () => {
      const other = await mkStaff(storeB, '남의 직원');
      await mkChange(other.id, '2026-12-03');

      const res = await list(storeA, '2026-12').expect(200);

      expect(res.body).toEqual([]);
    });

    it.each(['2026-13', '2026-1', '202612', 'abc', '2026-12-01', ''])('month "%s": 400', async (m) => {
      const res = await http().get(`${base(storeA)}?month=${m}`).set('Cookie', cookieA).expect(400);
      expect(res.body.code).toBe('VALIDATION_FAILED');
    });

    it('month 없음: 400', async () => {
      await http().get(base(storeA)).set('Cookie', cookieA).expect(400);
    });
  });

  // 기준 8
  describe('8. PATCH', () => {
    it('값 수정: 200, version 2, minutes·amount 갱신, DB 반영', async () => {
      const s = await staffWithShifts();
      const created = await post(storeA, { staffId: s.id, workDate: WED_TODAY, minutesDelta: 60, memo: '전' }).expect(201);

      const res = await patch(storeA, created.body.id, {
        staffId: s.id,
        workDate: WED_FUTURE,
        minutesDelta: -90,
        isAbsence: false,
        memo: '후',
        version: 1,
      }).expect(200);

      expect(res.body).toMatchObject({
        id: created.body.id,
        workDate: WED_FUTURE,
        minutesDelta: -90,
        minutes: -90,
        amount: -15000,
        memo: '후',
        version: 2,
        isAbsence: false,
      });
      const saved = await prisma.workChange.findUnique({ where: { id: created.body.id } });
      expect(saved?.version).toBe(2);
      expect(saved?.minutesDelta).toBe(-90);
      expect(iso(saved!.workDate)).toBe(WED_FUTURE);
      expect(await changeCount(storeA)).toBe(1);
    });

    it('옛 version: 409 CONFLICT 문구, 변경 없음', async () => {
      const s = await staffWithShifts();
      const c = await mkChange(s.id, WED_TODAY, { minutesDelta: 60, version: 2 });

      const res = await patch(storeA, c.id, {
        staffId: s.id,
        workDate: WED_TODAY,
        minutesDelta: 90,
        isAbsence: false,
        version: 1,
      }).expect(409);

      expect(res.body.code).toBe('CONFLICT');
      expect(res.body.message).toBe(CONFLICT_MESSAGE);
      const saved = await prisma.workChange.findUnique({ where: { id: c.id } });
      expect(saved?.minutesDelta).toBe(60);
      expect(saved?.version).toBe(2);
    });

    it('같은 version 으로 동시 PATCH 2건: 200 1건, 409 1건, version 2', async () => {
      const s = await staffWithShifts();
      const c = await mkChange(s.id, WED_TODAY, { minutesDelta: 60 });
      const body = (delta: number) => ({
        staffId: s.id,
        workDate: WED_TODAY,
        minutesDelta: delta,
        isAbsence: false,
        version: 1,
      });

      const results = await Promise.all([patch(storeA, c.id, body(90)), patch(storeA, c.id, body(120))]);

      expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
      const saved = await prisma.workChange.findUnique({ where: { id: c.id } });
      expect(saved?.version).toBe(2);
    });

    it('결근 여부 바꾸기(± → 결근): 400, 변경 없음', async () => {
      const s = await staffWithShifts();
      const c = await mkChange(s.id, WED_TODAY, { minutesDelta: 60 });

      await patch(storeA, c.id, {
        staffId: s.id,
        workDate: WED_TODAY,
        isAbsence: true,
        version: 1,
      }).expect(400);

      const saved = await prisma.workChange.findUnique({ where: { id: c.id } });
      expect(saved?.isAbsence).toBe(false);
      expect(saved?.version).toBe(1);
    });

    it('결근 여부 바꾸기(결근 → ±): 400, 변경 없음', async () => {
      const s = await staffWithShifts();
      const c = await mkChange(s.id, WED_TODAY, { minutesDelta: 0, isAbsence: true });

      await patch(storeA, c.id, {
        staffId: s.id,
        workDate: WED_TODAY,
        minutesDelta: 60,
        isAbsence: false,
        version: 1,
      }).expect(400);

      const saved = await prisma.workChange.findUnique({ where: { id: c.id } });
      expect(saved?.isAbsence).toBe(true);
    });

    it('결근 있는 날로 ± 기록 날짜 옮기기: 409, 변경 없음', async () => {
      const s = await staffWithShifts();
      await mkChange(s.id, WED_FUTURE, { minutesDelta: 0, isAbsence: true });
      const c = await mkChange(s.id, WED_TODAY, { minutesDelta: 60 });

      const res = await patch(storeA, c.id, {
        staffId: s.id,
        workDate: WED_FUTURE,
        minutesDelta: 60,
        isAbsence: false,
        version: 1,
      }).expect(409);

      expect(res.body.message).toBe(ABSENT_MESSAGE);
      const saved = await prisma.workChange.findUnique({ where: { id: c.id } });
      expect(iso(saved!.workDate)).toBe(WED_TODAY);
      expect(saved?.version).toBe(1);
    });

    it('± 있는 날로 결근 기록 날짜 옮기기: 409 추가·변경 문구', async () => {
      const s = await staffWithShifts();
      await mkChange(s.id, WED_FUTURE, { minutesDelta: 60 });
      const c = await mkChange(s.id, WED_TODAY, { minutesDelta: 0, isAbsence: true });

      const res = await patch(storeA, c.id, {
        staffId: s.id,
        workDate: WED_FUTURE,
        isAbsence: true,
        version: 1,
      }).expect(409);

      expect(res.body.message).toBe(HAS_CHANGE_MESSAGE);
    });

    it('결근 기록 날짜를 근무 없는 날로 옮기기: 400', async () => {
      const s = await staffWithShifts();
      const c = await mkChange(s.id, WED_TODAY, { minutesDelta: 0, isAbsence: true });

      const res = await patch(storeA, c.id, {
        staffId: s.id,
        workDate: THU,
        isAbsence: true,
        version: 1,
      }).expect(400);

      expect(res.body.message).toBe(NO_SHIFT_MESSAGE);
    });

    it('결근 기록 메모만 수정: 200, version 2, 결근 유지', async () => {
      const s = await staffWithShifts();
      const c = await mkChange(s.id, WED_TODAY, { minutesDelta: 0, isAbsence: true });

      const res = await patch(storeA, c.id, {
        staffId: s.id,
        workDate: WED_TODAY,
        isAbsence: true,
        memo: '병가',
        version: 1,
      }).expect(200);

      expect(res.body).toMatchObject({ isAbsence: true, memo: '병가', version: 2, minutes: -420 });
    });

    it('자기 자신과 같은 날로 수정(± 기록 날짜 그대로): 200', async () => {
      const s = await staffWithShifts();
      const c = await mkChange(s.id, WED_TODAY, { minutesDelta: 60 });

      await patch(storeA, c.id, {
        staffId: s.id,
        workDate: WED_TODAY,
        minutesDelta: 90,
        isAbsence: false,
        version: 1,
      }).expect(200);
    });

    it('없는 id: 404, 남의 매장 기록을 내 경로로: 404 변경 없음', async () => {
      const s = await staffWithShifts();
      const other = await mkStaff(storeB, '남의 직원');
      const c = await mkChange(other.id, WED_TODAY, { minutesDelta: 60 });
      const body = { staffId: s.id, workDate: WED_TODAY, minutesDelta: 90, isAbsence: false, version: 1 };

      const missing = await patch(storeA, MISSING_ID, body).expect(404);
      expect(missing.body.code).toBe('NOT_FOUND');
      await patch(storeA, c.id, body).expect(404);

      const saved = await prisma.workChange.findUnique({ where: { id: c.id } });
      expect(saved?.minutesDelta).toBe(60);
    });

    it('퇴사 직원 기록 PATCH(staffId 그대로, 메모 변경): 200, version 2', async () => {
      const ended = await mkStaff(storeA, '퇴사', { endedOn: d('2026-12-01') });
      const c = await mkChange(ended.id, WED_PAST, { minutesDelta: 60, memo: '전' });

      const res = await patch(storeA, c.id, {
        staffId: ended.id,
        workDate: WED_PAST,
        minutesDelta: 60,
        isAbsence: false,
        memo: '후',
        version: 1,
      }).expect(200);

      expect(res.body).toMatchObject({ id: c.id, staffId: ended.id, memo: '후', version: 2 });
      const saved = await prisma.workChange.findUnique({ where: { id: c.id } });
      expect(saved?.memo).toBe('후');
      expect(saved?.version).toBe(2);
    });

    it('재직 직원 기록을 퇴사 직원 staffId 로 PATCH: 404, 변경 없음', async () => {
      const s = await staffWithShifts();
      const ended = await mkStaff(storeA, '퇴사', { endedOn: d('2026-12-01') });
      const c = await mkChange(s.id, WED_TODAY, { minutesDelta: 60 });

      const res = await patch(storeA, c.id, {
        staffId: ended.id,
        workDate: WED_TODAY,
        minutesDelta: 60,
        isAbsence: false,
        version: 1,
      }).expect(404);

      expect(res.body.code).toBe('NOT_FOUND');
      const saved = await prisma.workChange.findUnique({ where: { id: c.id } });
      expect(saved?.staffId).toBe(s.id);
      expect(saved?.version).toBe(1);
    });

    it('검증 실패(0분): 400, 변경 없음', async () => {
      const s = await staffWithShifts();
      const c = await mkChange(s.id, WED_TODAY, { minutesDelta: 60 });

      await patch(storeA, c.id, {
        staffId: s.id,
        workDate: WED_TODAY,
        minutesDelta: 0,
        isAbsence: false,
        version: 1,
      }).expect(400);

      const saved = await prisma.workChange.findUnique({ where: { id: c.id } });
      expect(saved?.minutesDelta).toBe(60);
      expect(saved?.version).toBe(1);
    });
  });

  // 기준 9
  describe('9. DELETE', () => {
    it('204, 실제 삭제, GET 에서 빠짐', async () => {
      const s = await staffWithShifts();
      const c = await mkChange(s.id, WED_TODAY, { minutesDelta: 60 });

      await del(storeA, c.id).expect(204);

      expect(await prisma.workChange.findUnique({ where: { id: c.id } })).toBeNull();
      const res = await list(storeA, '2026-12').expect(200);
      expect(res.body).toEqual([]);
    });

    it('다시 DELETE: 404', async () => {
      const s = await staffWithShifts();
      const c = await mkChange(s.id, WED_TODAY, { minutesDelta: 60 });
      await del(storeA, c.id).expect(204);

      const res = await del(storeA, c.id).expect(404);

      expect(res.body.code).toBe('NOT_FOUND');
    });

    it('남의 매장 기록을 내 경로로: 404, 기록 그대로', async () => {
      const other = await mkStaff(storeB, '남의 직원');
      const c = await mkChange(other.id, WED_TODAY, { minutesDelta: 60 });

      const res = await del(storeA, c.id).expect(404);

      expect(res.body.code).toBe('NOT_FOUND');
      expect(await prisma.workChange.findUnique({ where: { id: c.id } })).not.toBeNull();
    });

    it('결근 삭제(결근 취소) 뒤 같은 날 ± POST: 201', async () => {
      const s = await staffWithShifts();
      const absent = await post(storeA, { staffId: s.id, workDate: WED_TODAY, isAbsence: true }).expect(201);
      await post(storeA, { staffId: s.id, workDate: WED_TODAY, minutesDelta: 30 }).expect(409);

      await del(storeA, absent.body.id).expect(204);
      await post(storeA, { staffId: s.id, workDate: WED_TODAY, minutesDelta: 30 }).expect(201);

      expect(await changeCount(storeA)).toBe(1);
    });
  });
});
