import { expect, test, type Locator, type Page } from '@playwright/test';
import { loginAsTestOwner } from './helpers';

// 스케줄표 대시보드, 하루 스케줄 모달 (명세 04-3 기준 7~13, SCH-01, MOD-SCH-08)
// 실제 오늘(Asia/Seoul) 기준. 시간 고정 안 함
const SHOT_DIR = 'test-results/screens';
const WEEKDAY_NAMES = ['일', '월', '화', '수', '목', '금', '토'];
const WAGE_A = 10500;
const WAGE_B = 10000;
const HOURS_A = 4; // 김민지 매일 10~14시
const HOURS_B = 4; // 이서준 매일 15~19시
const DAILY_PAY = HOURS_A * WAGE_A + HOURS_B * WAGE_B; // 82,000
const NOTICE =
  '주휴수당과 야간수당은 포함하지 않은 금액이에요. 주 15시간 이상 일하는 직원은 주휴수당이 따로 생길 수 있어 실제 월급과 다를 수 있어요.';

type Ymd = { y: number; m: number; d: number };

function seoulToday(): Ymd {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  const [y, m, d] = parts.split('-').map(Number);
  return { y, m, d };
}

const iso = ({ y, m, d }: Ymd) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const addDays = ({ y, m, d }: Ymd, n: number): Ymd => {
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
};
const weekdayOf = ({ y, m, d }: Ymd) => new Date(Date.UTC(y, m - 1, d)).getUTCDay();
const wdName = (v: Ymd) => WEEKDAY_NAMES[weekdayOf(v)];
const won = (n: number) => `${n.toLocaleString('en-US')}원`;

// 이번 주 월~일
function weekDays(): Ymd[] {
  const today = seoulToday();
  const offset = (weekdayOf(today) + 6) % 7;
  const mon = addDays(today, -offset);
  return Array.from({ length: 7 }, (_, i) => addDays(mon, i));
}

// "이번 주 근무 · 12월 7일 ~ 13일" / 달이 바뀌면 "12월 28일 ~ 1월 3일"
function weekTitle(): string {
  const days = weekDays();
  const a = days[0];
  const b = days[6];
  const end = a.m === b.m ? `${b.d}일` : `${b.m}월 ${b.d}일`;
  return `이번 주 근무 · ${a.m}월 ${a.d}일 ~ ${end}`;
}

// 오늘부터 이번 달 말일까지 일수 (근무는 오늘부터 적용)
function remainingDays(): number {
  const { y, m, d } = seoulToday();
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return last - d + 1;
}

// 요일 카드(button) "월 12/7"
const dayCard = (page: Page, v: Ymd) => page.getByRole('button', { name: new RegExp(`^${wdName(v)} ${v.m}/${v.d}(?!\\d)`) });

// 인건비 카드: 제목 요소의 부모가 카드 (구현 가정)
const laborCard = (page: Page, title: string): Locator => page.getByText(title, { exact: true }).locator('xpath=..');

type Ids = { storeId: string; staffA: string; staffB: string };

// 테스트 사장님의 매장 전부 삭제 → 매장·직원 2명 → 김민지 매일 10~14시, 이서준 매일 15~19시 (오늘부터)
async function resetAndSeed(page: Page): Promise<Ids> {
  const list = await page.request.get('/api/stores');
  expect(list.status()).toBe(200);
  const stores: { id: string }[] = await list.json();
  for (const s of stores) {
    const del = await page.request.delete(`/api/stores/${s.id}`);
    expect(del.status()).toBe(204);
  }
  const created = await page.request.post('/api/stores', { data: { name: '대시보드 테스트 매장' } });
  expect(created.status()).toBe(201);
  const store: { id: string } = await created.json();

  const mkStaff = async (name: string, wage: number) => {
    const r = await page.request.post(`/api/stores/${store.id}/staff`, { data: { name, hourlyWage: wage } });
    expect(r.status()).toBe(201);
    return ((await r.json()) as { id: string }).id;
  };
  const staffA = await mkStaff('김민지', WAGE_A);
  const staffB = await mkStaff('이서준', WAGE_B);

  const mkShift = async (staffId: string, startHour: number, hours: number) => {
    const r = await page.request.post(`/api/stores/${store.id}/shifts`, {
      data: {
        staffId,
        weekdays: [0, 1, 2, 3, 4, 5, 6],
        startMinute: startHour * 60,
        endMinute: (startHour + hours) * 60,
        effectiveFrom: iso(seoulToday()),
      },
    });
    expect(r.status()).toBe(201);
  };
  await mkShift(staffA, 10, HOURS_A);
  await mkShift(staffB, 15, HOURS_B);

  return { storeId: store.id, staffA, staffB };
}

async function apiAddChange(page: Page, storeId: string, data: Record<string, unknown>): Promise<void> {
  const r = await page.request.post(`/api/stores/${storeId}/work-changes`, {
    data: { workDate: iso(seoulToday()), ...data },
  });
  expect(r.status()).toBe(201);
}

async function openDashboard(page: Page, ids: Ids): Promise<void> {
  await page.goto(`/stores/${ids.storeId}/schedule`);
  await expect(page.getByText(weekTitle(), { exact: true })).toBeVisible();
}

test.describe.configure({ mode: 'serial' });

test.describe('스케줄표 대시보드 (04-3)', () => {
  let ids: Ids;

  test.beforeEach(async ({ page }) => {
    await loginAsTestOwner(page);
    ids = await resetAndSeed(page);
  });

  test.afterEach(async ({ page }) => {
    const list = await page.request.get('/api/stores');
    const stores: { id: string }[] = await list.json();
    for (const s of stores) await page.request.delete(`/api/stores/${s.id}`);
  });

  test('7: 메뉴 "스케줄표" → /schedule, "대시보드" 탭 강조, 카드 3개 제목·설명, "이번 주 근무 · …"', async ({ page }) => {
    await page.goto(`/stores/${ids.storeId}`);
    await page.getByRole('link', { name: '스케줄표', exact: true }).click();

    await expect(page).toHaveURL(new RegExp(`/stores/${ids.storeId}/schedule$`));
    await expect(page.getByRole('link', { name: '대시보드', exact: true })).toHaveClass(/text-primary/);
    await expect(page.getByRole('link', { name: '정시 스케줄표', exact: true }).first()).not.toHaveClass(/text-primary/);

    await expect(page.getByText('주간 예상 인건비', { exact: true })).toBeVisible();
    await expect(page.getByText('정시 스케줄표 기준', { exact: true })).toBeVisible();
    await expect(page.getByText('이번 달 예상 인건비', { exact: true })).toBeVisible();
    await expect(page.getByText('이번 달 근무 시간', { exact: true })).toBeVisible();
    await expect(page.getByText('정시 스케줄표 + 특이사항', { exact: true })).toHaveCount(2);
    await expect(page.getByText(weekTitle(), { exact: true })).toBeVisible();
  });

  test('8: 오늘 카드 "· 오늘"·"김민지 외 1명"·"근무 2명", 카드 7개, 급여 표 줄·합계 줄·안내 문구', async ({ page }) => {
    await openDashboard(page, ids);
    const today = seoulToday();
    const days = remainingDays();

    // 요일 카드 7개, 오늘 카드
    await expect(page.getByRole('button', { name: /^[월화수목금토일] \d+\/\d+/ })).toHaveCount(7);
    const todayCard = dayCard(page, today);
    await expect(todayCard).toContainText('· 오늘');
    await expect(todayCard).toContainText('김민지 외 1명');
    await expect(todayCard).toContainText('근무 2명');
    await expect(todayCard).not.toContainText('특이사항');
    // 오늘 카드만 "· 오늘"
    await expect(page.getByText('· 오늘')).toHaveCount(1);
    // 오늘 앞 요일은 근무표 적용 전이라 근무 없음
    const before = weekDays().filter((v) => iso(v) < iso(today));
    for (const v of before) await expect(dayCard(page, v)).toContainText('근무 없음');

    // 인건비 카드: 주 = 매일 근무 7일, 이번 달 = 오늘부터 말일
    await expect(laborCard(page, '주간 예상 인건비')).toContainText(won(7 * DAILY_PAY));
    await expect(laborCard(page, '이번 달 예상 인건비')).toContainText(won(days * DAILY_PAY));
    await expect(laborCard(page, '이번 달 근무 시간')).toContainText(`${days * (HOURS_A + HOURS_B)}시간`);

    // 급여 표
    await expect(page.getByText(`${today.m}월 직원별 급여`, { exact: true })).toBeVisible();
    await expect(page.getByText('근무 시간 × 시급', { exact: true })).toBeVisible();
    for (const col of ['직원', '시급', '근무일', '근무표 시간', '추가·변경', '이번 달 시간', '예상 월급']) {
      await expect(page.getByRole('columnheader', { name: col, exact: true })).toBeVisible();
    }
    const rowA = page.getByRole('row', { name: /김민지/ });
    await expect(rowA.getByText(won(WAGE_A), { exact: true })).toBeVisible();
    await expect(rowA.getByText(`${days}일`, { exact: true })).toBeVisible();
    await expect(rowA.getByText(`${days * HOURS_A}h`, { exact: true })).toHaveCount(2);
    await expect(rowA.getByText('0시간', { exact: true })).toBeVisible();
    await expect(rowA.getByText(won(days * HOURS_A * WAGE_A), { exact: true })).toBeVisible();
    const rowB = page.getByRole('row', { name: /이서준/ });
    await expect(rowB.getByText(won(WAGE_B), { exact: true })).toBeVisible();
    await expect(rowB.getByText(won(days * HOURS_B * WAGE_B), { exact: true })).toBeVisible();

    const total = page.getByRole('row', { name: /^합계/ });
    await expect(total.getByText(`${days * (HOURS_A + HOURS_B)}h`, { exact: true })).toHaveCount(2);
    await expect(total.getByText('0시간', { exact: true })).toBeVisible();
    await expect(total.getByText(won(days * DAILY_PAY), { exact: true })).toBeVisible();

    await expect(page.getByText(NOTICE, { exact: true })).toBeVisible();
  });

  test('9: 특이사항 +90분 → 오늘 카드 "특이사항 1건", 표 "+1.5시간"·이번 달 시간·예상 월급 반영', async ({ page }) => {
    await apiAddChange(page, ids.storeId, { staffId: ids.staffA, minutesDelta: 90 });
    await openDashboard(page, ids);
    const days = remainingDays();

    await expect(dayCard(page, seoulToday())).toContainText('특이사항 1건');
    await expect(page.getByText('특이사항 1건', { exact: true })).toHaveCount(1);

    const rowA = page.getByRole('row', { name: /김민지/ });
    await expect(rowA.getByText('+1.5시간', { exact: true })).toBeVisible();
    await expect(rowA.getByText(`${days * HOURS_A}h`, { exact: true })).toBeVisible();
    await expect(rowA.getByText(`${days * HOURS_A + 1.5}h`, { exact: true })).toBeVisible();
    // (4일수 + 1.5)시간 × 10,500
    await expect(rowA.getByText(won(days * HOURS_A * WAGE_A + 15750), { exact: true })).toBeVisible();

    const total = page.getByRole('row', { name: /^합계/ });
    await expect(total.getByText('+1.5시간', { exact: true })).toBeVisible();
    await expect(total.getByText(won(days * DAILY_PAY + 15750), { exact: true })).toBeVisible();
    await expect(laborCard(page, '이번 달 예상 인건비')).toContainText(won(days * DAILY_PAY + 15750));
    await expect(laborCard(page, '이번 달 근무 시간')).toContainText(`${days * (HOURS_A + HOURS_B) + 1.5}시간`);
    // 주간 예상 인건비는 정시 스케줄표 기준이라 그대로
    await expect(laborCard(page, '주간 예상 인건비')).toContainText(won(7 * DAILY_PAY));
  });

  test('10: 오늘 카드 클릭 → 하루 스케줄 모달, 근무 줄, 결근 줄 취소선, 특이사항 줄', async ({ page }) => {
    await apiAddChange(page, ids.storeId, { staffId: ids.staffA, minutesDelta: 90 });
    await apiAddChange(page, ids.storeId, { staffId: ids.staffB, isAbsence: true });
    await openDashboard(page, ids);
    const today = seoulToday();

    await dayCard(page, today).click();

    const dialog = page.getByRole('dialog', { name: `${today.m}월 ${today.d}일 (${wdName(today)}) 스케줄`, exact: true });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText('근무 2명', { exact: true })).toBeVisible();
    await expect(dialog.getByText('10~14시', { exact: true })).toBeVisible();
    await expect(dialog.getByText('15~19시', { exact: true })).toBeVisible();

    // 결근 줄만 취소선, 근무 줄은 없음
    await expect(dialog.getByText('15~19시', { exact: true })).toHaveCSS('text-decoration-line', /line-through/);
    await expect(dialog.getByText('이서준', { exact: true }).first()).toHaveCSS('text-decoration-line', /line-through/);
    await expect(dialog.getByText('10~14시', { exact: true })).not.toHaveCSS('text-decoration-line', /line-through/);
    await expect(dialog.getByText('김민지', { exact: true }).first()).not.toHaveCSS('text-decoration-line', /line-through/);

    // 특이사항 줄
    await expect(dialog.getByText('특이사항 2건', { exact: true })).toBeVisible();
    await expect(dialog.getByText('+1.5시간', { exact: true })).toBeVisible();
    await expect(dialog.getByText(`−${HOURS_B}시간`, { exact: true })).toBeVisible();
    await expect(dialog.getByRole('button', { name: '+ 특이사항 작성' })).toBeVisible();

    // 줄 누르면 MOD-SCH-07
    await dialog.getByText('+1.5시간', { exact: true }).click();
    const edit = page.getByRole('dialog', { name: '추가·변경 근무 수정', exact: true });
    await expect(edit).toBeVisible();
    await expect(edit.getByRole('button', { name: '기록 삭제' })).toBeVisible();
  });

  test('11: "+ 특이사항 작성" → 날짜 그날로 채움 → 저장 → 모달 "특이사항 1건", 대시보드 카드 갱신', async ({ page }) => {
    await openDashboard(page, ids);
    // 오늘이 아닌 날 (일요일이면 월요일)
    const days = weekDays();
    const target = weekdayOf(seoulToday()) === 0 ? days[0] : days[6];

    await dayCard(page, target).click();
    const dayDialog = page.getByRole('dialog', {
      name: `${target.m}월 ${target.d}일 (${wdName(target)}) 스케줄`,
      exact: true,
    });
    await expect(dayDialog).toBeVisible();
    await dayDialog.getByRole('button', { name: '+ 특이사항 작성' }).click();

    const form = page.getByRole('dialog', { name: '추가·변경 근무', exact: true });
    await expect(form).toBeVisible();
    await expect(form.getByLabel('날짜', { exact: true })).toHaveText(`${target.y}년 ${target.m}월 ${target.d}일 (${wdName(target)})`);
    await form.getByLabel('직원', { exact: true }).selectOption({ label: '김민지' });
    await form.getByRole('button', { name: '30분 늘리기' }).click();
    await form.getByLabel('메모').fill('대시보드 작성');
    await form.getByRole('button', { name: '저장', exact: true }).click();

    // 작성 모달만 닫히고 하루 스케줄 모달은 갱신
    await expect(form).toHaveCount(0);
    await expect(dayDialog).toBeVisible();
    await expect(dayDialog.getByText('특이사항 1건', { exact: true })).toBeVisible();
    await expect(dayDialog.getByText('대시보드 작성')).toBeVisible();

    // 대시보드 카드 갱신
    await dayDialog.getByRole('button', { name: '닫기' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(dayCard(page, target)).toContainText('특이사항 1건');
  });

  test('11-1: 하루 스케줄 모달 위 특이사항 작성 모달에서 Esc → 위 모달만 닫힘, 다시 Esc → 하루 스케줄 모달 닫힘', async ({ page }) => {
    await openDashboard(page, ids);
    const today = seoulToday();
    await dayCard(page, today).click();
    const dayDialog = page.getByRole('dialog', { name: `${today.m}월 ${today.d}일 (${wdName(today)}) 스케줄`, exact: true });
    await expect(dayDialog).toBeVisible();
    await dayDialog.getByRole('button', { name: '+ 특이사항 작성' }).click();
    const form = page.getByRole('dialog', { name: '추가·변경 근무', exact: true });
    await expect(form).toBeVisible();

    await page.keyboard.press('Escape');

    await expect(form).toHaveCount(0);
    await expect(dayDialog).toBeVisible();

    await page.keyboard.press('Escape');

    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('11-2: 하루 스케줄 모달 위 특이사항 수정 모달에서 Esc → 위 모달만 닫힘, 다시 Esc → 하루 스케줄 모달 닫힘', async ({ page }) => {
    await apiAddChange(page, ids.storeId, { staffId: ids.staffA, minutesDelta: 90 });
    await openDashboard(page, ids);
    const today = seoulToday();
    await dayCard(page, today).click();
    const dayDialog = page.getByRole('dialog', { name: `${today.m}월 ${today.d}일 (${wdName(today)}) 스케줄`, exact: true });
    await dayDialog.getByText('+1.5시간', { exact: true }).click();
    const edit = page.getByRole('dialog', { name: '추가·변경 근무 수정', exact: true });
    await expect(edit).toBeVisible();

    await page.keyboard.press('Escape');

    await expect(edit).toHaveCount(0);
    await expect(dayDialog).toBeVisible();

    await page.keyboard.press('Escape');

    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('12: 이번 주 근무 오른쪽 "정시 스케줄표" 링크 → /schedule/weekly', async ({ page }) => {
    await openDashboard(page, ids);

    // 탭 링크 + 이번 주 근무 링크 = 2개, 뒤쪽이 이번 주 근무 쪽
    const links = page.getByRole('link', { name: '정시 스케줄표', exact: true });
    await expect(links).toHaveCount(2);
    await links.last().click();

    await expect(page).toHaveURL(new RegExp(`/stores/${ids.storeId}/schedule/weekly$`));
  });

  test('13: 캡처 SCH-01 대시보드, MOD-SCH-08 하루 스케줄', async ({ page }) => {
    await apiAddChange(page, ids.storeId, { staffId: ids.staffA, minutesDelta: 90, memo: '마감 도움' });
    await apiAddChange(page, ids.storeId, { staffId: ids.staffB, isAbsence: true });
    await openDashboard(page, ids);
    await expect(page.getByRole('row', { name: /^합계/ })).toBeVisible();
    await page.screenshot({ path: `${SHOT_DIR}/schedule-dashboard.png`, fullPage: true });

    const today = seoulToday();
    await dayCard(page, today).click();
    await expect(
      page.getByRole('dialog', { name: `${today.m}월 ${today.d}일 (${wdName(today)}) 스케줄`, exact: true }),
    ).toBeVisible();
    // 데이터 불러온 뒤 캡처
    await expect(page.getByRole('dialog').getByText('근무 2명', { exact: true })).toBeVisible();
    await page.screenshot({ path: `${SHOT_DIR}/day-schedule-modal.png`, fullPage: true });
  });
});
