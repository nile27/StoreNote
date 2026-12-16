import { expect, test, type Page } from '@playwright/test';
import { loginAsTestOwner } from './helpers';

// 홈 요약 화면 (명세 07-2 기준 8~12, HOM-01, MOD-SCH-04, MOD-CAL-01)
// 실제 오늘(Asia/Seoul) 기준. 금액은 서버 API 값(overview·days)을 같은 형식으로 바꿔 비교
const SHOT_DIR = 'test-results/screens';
const STORE_NAME = '홈 테스트 매장';
const WEEKDAY_NAMES = ['일', '월', '화', '수', '목', '금', '토'];

function todayIso(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}
const parts = () => todayIso().split('-').map(Number) as [number, number, number];
const weekday = () => {
  const [y, m, d] = parts();
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
};
// "12월 16일 수요일 기준"
const baseLabel = () => {
  const [, m, d] = parts();
  return `${m}월 ${d}일 ${WEEKDAY_NAMES[weekday()]}요일 기준`;
};
const won = (n: number) => `${n.toLocaleString('en-US')}원`;
// 최근 6개월 label "7월"
const monthLabels = () => {
  const [y, m] = parts();
  return [-5, -4, -3, -2, -1, 0].map((n) => `${new Date(Date.UTC(y, m - 1 + n, 1)).getUTCMonth() + 1}월`);
};

async function resetStore(page: Page): Promise<string> {
  const list = await page.request.get('/api/stores');
  expect(list.status()).toBe(200);
  const stores: { id: string }[] = await list.json();
  for (const s of stores) {
    const del = await page.request.delete(`/api/stores/${s.id}`);
    expect(del.status()).toBe(204);
  }
  const created = await page.request.post('/api/stores', { data: { name: STORE_NAME } });
  expect(created.status()).toBe(201);
  return ((await created.json()) as { id: string }).id;
}

async function apiOk(page: Page, path: string, data: unknown): Promise<{ id: string }> {
  const r = await page.request.post(path, { data });
  expect(r.status()).toBe(201);
  return (await r.json()) as { id: string };
}

async function addStaffWithShift(page: Page, storeId: string, name: string, startMinute: number, endMinute: number) {
  const staff = await apiOk(page, `/api/stores/${storeId}/staff`, { name, hourlyWage: 10000 });
  await apiOk(page, `/api/stores/${storeId}/shifts`, {
    staffId: staff.id,
    weekdays: [0, 1, 2, 3, 4, 5, 6],
    startMinute,
    endMinute,
    effectiveFrom: todayIso(),
  });
}

async function openHome(page: Page, storeId: string): Promise<void> {
  await page.goto(`/stores/${storeId}`);
  await expect(page.getByRole('heading', { name: `${STORE_NAME} 오늘 운영 현황`, exact: true })).toBeVisible();
}

// 카드: 라벨 글자와 안에 든 글자(must)를 모두 가진 가장 안쪽 div
const card = (page: Page, label: string, must: string) =>
  page
    .locator('div')
    .filter({ has: page.getByText(label, { exact: true }), hasText: must })
    .last();

// 이름이 같은 버튼·링크 (링크로 만들든 버튼으로 만들든 허용)
const action = (page: Page, name: string) =>
  page.getByRole('link', { name, exact: true }).or(page.getByRole('button', { name, exact: true }));

test.describe.configure({ mode: 'serial' });

test.describe('홈 요약 화면 (07-2)', () => {
  let storeId: string;

  test.beforeEach(async ({ page }) => {
    await loginAsTestOwner(page);
    storeId = await resetStore(page);
  });

  test.afterEach(async ({ page }) => {
    const list = await page.request.get('/api/stores');
    const stores: { id: string }[] = await list.json();
    for (const s of stores) await page.request.delete(`/api/stores/${s.id}`);
  });

  test('8: 제목·기준 날짜·금액·"N건"·"N명 근무"·"14kg 구매 필요"·막대 6개 label', async ({ page }) => {
    await apiOk(page, `/api/stores/${storeId}/sales`, { saleDate: todayIso(), channelName: '매장', amount: 100000 });
    await apiOk(page, `/api/stores/${storeId}/expenses`, { expenseDate: todayIso(), name: '포장재', amount: 30000 });
    await apiOk(page, `/api/stores/${storeId}/items`, { name: '깍두기', unit: 'kg', baseQty: 20, currentQty: 6 });
    await apiOk(page, `/api/stores/${storeId}/items`, { name: '포장 용기', unit: '개', baseQty: 200, currentQty: 20 });
    await addStaffWithShift(page, storeId, '김민지', 600, 900);
    await addStaffWithShift(page, storeId, '박준호', 1080, 1320);
    await apiOk(page, `/api/stores/${storeId}/schedules`, { title: '채소 발주 전화', startDate: todayIso(), repeat: 'ONCE' });

    // 기대값은 서버 계산 값 (고정비·인건비 포함)
    const overview = (await (await page.request.get(`/api/stores/${storeId}/finance/overview`)).json()) as {
      thisMonth: { net: number; salesTotal: number; expenseTotal: number };
    };
    const day = (await (await page.request.get(`/api/stores/${storeId}/finance/days/${todayIso()}`)).json()) as {
      summary: { net: number };
    };
    const { net, salesTotal, expenseTotal } = overview.thisMonth;

    await openHome(page, storeId);

    await expect(page.getByText(baseLabel(), { exact: true })).toBeVisible();
    await expect(card(page, '이번 달 순수익', won(net)).getByText(won(net), { exact: true })).toBeVisible();
    await expect(card(page, '이번 달 순수익', '매출 − 지출').getByText('매출 − 지출', { exact: true })).toBeVisible();
    await expect(card(page, '오늘 순수익', won(day.summary.net)).getByText(won(day.summary.net), { exact: true })).toBeVisible();
    await expect(page.getByText('오늘 매출 − 오늘 지출', { exact: true })).toBeVisible();
    await expect(card(page, '확인 필요한 항목', '2건').getByText('2건', { exact: true })).toBeVisible();
    await expect(page.getByText('구매가 필요한 재고', { exact: true })).toBeVisible();

    const profit = card(page, '손익 요약', '이번 달 번 돈 (매출)');
    await expect(profit.getByText(won(salesTotal), { exact: true })).toBeVisible();
    await expect(profit.getByText(`-${won(expenseTotal)}`, { exact: true })).toBeVisible();

    const stock = card(page, '재고 현황', '깍두기');
    await expect(stock.getByText('구매 필요', { exact: true })).toBeVisible();
    await expect(stock.getByText('14kg 구매 필요', { exact: true })).toBeVisible();
    await expect(stock.getByText('180개 구매 필요', { exact: true })).toBeVisible();

    const work = card(page, '오늘 스케줄표', '김민지');
    await expect(work.getByText('2명 근무', { exact: true })).toBeVisible();
    await expect(work.getByText('10:00 ~ 15:00', { exact: true })).toBeVisible();
    await expect(work.getByText('18:00 ~ 22:00', { exact: true })).toBeVisible();

    const upcoming = card(page, '다가오는 일정', '채소 발주 전화');
    await expect(upcoming.getByRole('checkbox', { name: '채소 발주 전화 완료', exact: true })).toBeVisible();

    for (const label of monthLabels()) {
      await expect(page.getByText(label, { exact: true }).first()).toBeVisible();
    }
    await page.screenshot({ path: `${SHOT_DIR}/home.png`, fullPage: true });
  });

  test('9: 비면 안내 문구 3개, "구매 필요"·"N명 근무" 배지 숨김, 쓴 돈·건수 0', async ({ page }) => {
    await openHome(page, storeId);

    await expect(page.getByText('구매가 필요한 재고가 없어요.', { exact: true })).toBeVisible();
    await expect(page.getByText('오늘 근무자가 없어요.', { exact: true })).toBeVisible();
    await expect(page.getByText('다가오는 일정이 없어요.', { exact: true })).toBeVisible();
    await expect(page.getByText('구매 필요', { exact: true })).toHaveCount(0);
    await expect(page.getByText(/^\d+명 근무$/)).toHaveCount(0);
    await expect(page.getByText('0건', { exact: true })).toBeVisible();
    const profit = card(page, '손익 요약', '이번 달 번 돈 (매출)');
    await expect(profit.getByText('0원', { exact: true })).toHaveCount(2);
    await page.screenshot({ path: `${SHOT_DIR}/home-empty.png`, fullPage: true });
  });

  test('9: 0 표시 색: "0건"·쓴 돈 "0원" 은 회색 (기존 회색 글자 text-ink-tertiary 와 같은 색)', async ({ page }) => {
    await openHome(page, storeId);

    const gray = await page.getByText('확인 필요한 항목', { exact: true }).evaluate((el) => getComputedStyle(el).color);
    const color = (loc: ReturnType<Page['getByText']>) => loc.evaluate((el) => getComputedStyle(el).color);
    const profit = card(page, '손익 요약', '이번 달 쓴 돈 (지출)');
    const expenseRow = profit.getByText('이번 달 쓴 돈 (지출)', { exact: true }).locator('xpath=..');

    expect(await color(page.getByText('0건', { exact: true }))).toBe(gray);
    expect(await color(expenseRow.getByText('0원', { exact: true }))).toBe(gray);
  });

  test('9: 0 이 아니면 색 유지: "2건" 은 회색 아님, 쓴 돈 "-N원" 은 빨강 (회색 아님)', async ({ page }) => {
    await apiOk(page, `/api/stores/${storeId}/expenses`, { expenseDate: todayIso(), name: '포장재', amount: 30000 });
    await apiOk(page, `/api/stores/${storeId}/items`, { name: '깍두기', unit: 'kg', baseQty: 20, currentQty: 6 });
    await apiOk(page, `/api/stores/${storeId}/items`, { name: '포장 용기', unit: '개', baseQty: 200, currentQty: 20 });
    await openHome(page, storeId);

    const gray = await page.getByText('확인 필요한 항목', { exact: true }).evaluate((el) => getComputedStyle(el).color);
    const colorOf = (text: string) =>
      page.getByText(text, { exact: true }).first().evaluate((el) => getComputedStyle(el).color);
    // 이번 달 순수익 카드에도 같은 금액이 있어 쓴 돈은 손익 요약 카드 안에서 찾음
    const expenseColor = card(page, '손익 요약', '이번 달 쓴 돈 (지출)')
      .getByText('-30,000원', { exact: true })
      .evaluate((el) => getComputedStyle(el).color);
    expect(await colorOf('2건')).not.toBe(gray);
    expect(await expenseColor).not.toBe(gray);
    // 빨강은 "14kg 구매 필요" 와 같은 위험 색
    expect(await expenseColor).toBe(await colorOf('14kg 구매 필요'));
  });

  // 막대 요소 가정: 막대 6개 각각 data-testid="month-bar" (순서 = months 순서, 오래된 달 → 이번 달)
  test('8: 적자 달 막대는 빨간색, 흑자 달 막대는 빨간색 아님, 적자 달 막대 높이가 가장 큼', async ({ page }) => {
    const [y, m] = parts();
    const last = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 10);
    await apiOk(page, `/api/stores/${storeId}/sales`, { saleDate: last, channelName: '매장', amount: 100000 });
    await apiOk(page, `/api/stores/${storeId}/expenses`, { expenseDate: todayIso(), name: '큰 지출', amount: 500000 });
    await openHome(page, storeId);

    const bars = page.locator('[data-testid="month-bar"]');
    await expect(bars).toHaveCount(6);
    const bg = (i: number) => bars.nth(i).evaluate((el) => getComputedStyle(el).backgroundColor);
    const height = (i: number) => bars.nth(i).evaluate((el) => el.getBoundingClientRect().height);
    // 위험 색 기준: 쓴 돈 "-500,000원" 글자색
    const danger = await card(page, '손익 요약', '이번 달 쓴 돈 (지출)')
      .getByText('-500,000원', { exact: true })
      .evaluate((el) => getComputedStyle(el).color);

    expect(await bg(5)).toBe(danger);
    expect(await bg(4)).not.toBe(danger);
    expect(await bg(3)).not.toBe(danger);
    // 이번 달 |net| 500,000 이 최대(비율 1), 지난달 100,000(비율 0.2)
    expect(await height(5)).toBeGreaterThan(await height(4));
    expect(await height(5)).toBeGreaterThan(5 * (await height(4)) * 0.9 - 8);
  });

  test('10: "오늘 매출·지출 입력"(위쪽·손익 요약) → FIN-04 오늘', async ({ page }) => {
    await openHome(page, storeId);
    const buttons = action(page, '오늘 매출·지출 입력');
    await expect(buttons).toHaveCount(2);

    await buttons.first().click();
    await expect(page).toHaveURL(new RegExp(`/stores/${storeId}/finance/${todayIso()}$`));
    await page.goBack();
    await openHome(page, storeId);
    await buttons.last().click();
    await expect(page).toHaveURL(new RegExp(`/stores/${storeId}/finance/${todayIso()}$`));
  });

  for (const [name, path] of [
    ['손익 상세', '/finance'],
    ['재고 관리', '/inventory'],
    ['남은 수량 입력', '/inventory'],
    ['주간 근무표', '/schedule'],
    ['전체 일정', '/calendar'],
  ] as const) {
    test(`10: "${name}" → ${path}`, async ({ page }) => {
      await openHome(page, storeId);
      await action(page, name).click();
      await expect(page).toHaveURL(new RegExp(`/stores/${storeId}${path}`));
    });
  }

  test('11: "일정 추가" → MOD-CAL-01 저장 → 홈 다가오는 일정에 새 줄', async ({ page }) => {
    await openHome(page, storeId);
    await expect(page.getByText('다가오는 일정이 없어요.', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: '일정 추가', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: '일정 추가', exact: true });
    await expect(dialog).toBeVisible();
    await dialog.getByLabel('이름', { exact: true }).fill('세금 신고');
    await dialog.getByRole('button', { name: '저장', exact: true }).click();

    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByText('세금 신고', { exact: true })).toBeVisible();
    await expect(page.getByText('다가오는 일정이 없어요.', { exact: true })).toHaveCount(0);
    await expect(page.getByRole('checkbox', { name: '세금 신고 완료', exact: true })).not.toBeChecked();
  });

  test('11: 체크박스 → 이름 취소선, 새로고침 뒤에도 유지', async ({ page }) => {
    await apiOk(page, `/api/stores/${storeId}/schedules`, { title: '서류 제출', startDate: todayIso(), repeat: 'ONCE' });
    await openHome(page, storeId);

    await page.getByRole('checkbox', { name: '서류 제출 완료', exact: true }).check();

    await expect(page.getByRole('checkbox', { name: '서류 제출 완료', exact: true })).toBeChecked();
    await expect(page.getByText('서류 제출', { exact: true })).toHaveCSS('text-decoration-line', 'line-through');

    await page.reload();
    await expect(page.getByRole('checkbox', { name: '서류 제출 완료', exact: true })).toBeChecked();
    await expect(page.getByText('서류 제출', { exact: true })).toHaveCSS('text-decoration-line', 'line-through');
  });

  test('12: "추가·변경 근무 기록" → MOD-SCH-04 열림, 날짜 오늘', async ({ page }) => {
    await addStaffWithShift(page, storeId, '김민지', 600, 900);
    await openHome(page, storeId);

    await page.getByRole('button', { name: '추가·변경 근무 기록', exact: true }).click();

    const dialog = page.getByRole('dialog', { name: '추가·변경 근무', exact: true });
    await expect(dialog).toBeVisible();
    const [, m, d] = parts();
    await expect(dialog.getByLabel('날짜', { exact: true })).toContainText(`${m}월 ${d}일`);
    await page.screenshot({ path: `${SHOT_DIR}/home-work-change-modal.png`, fullPage: true });
  });
});
