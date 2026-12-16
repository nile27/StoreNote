import { expect, test, type Page } from '@playwright/test';
import { loginAsTestOwner } from './helpers';

// 월별 손익 화면 (명세 06-3 기준 13~20, 22, FIN-01, FIN-02, FIN-03, CMP-03)
const SHOT_DIR = 'test-results/screens';
const WEEKDAY_NAMES = ['일', '월', '화', '수', '목', '금', '토'];

const pad = (n: number) => String(n).padStart(2, '0');

// 서버와 같은 기준의 오늘(Asia/Seoul)
function todayIso(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}`;
}

// "12월 15일 (화)"
function monthDay(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return `${m}월 ${d}일 (${WEEKDAY_NAMES[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]})`;
}

// 그 달 안에서 오늘이 몇 주차인지 (월요일 시작, 1일이 든 주가 1주차)
function weekIndexOf(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  let idx = 1;
  for (let day = 2; day <= d; day++) {
    if (new Date(Date.UTC(y, m - 1, day)).getUTCDay() === 1) idx++;
  }
  return idx;
}

// 테스트 사장님의 매장 전부 삭제 → 매장 하나 생성
async function resetStore(page: Page): Promise<string> {
  const list = await page.request.get('/api/stores');
  expect(list.status()).toBe(200);
  const stores: { id: string }[] = await list.json();
  for (const s of stores) {
    const del = await page.request.delete(`/api/stores/${s.id}`);
    expect(del.status()).toBe(204);
  }
  const created = await page.request.post('/api/stores', { data: { name: '월별 손익 테스트 매장' } });
  expect(created.status()).toBe(201);
  return ((await created.json()) as { id: string }).id;
}

async function apiAddSale(page: Page, storeId: string, saleDate: string, channelName: string, amount: number) {
  const r = await page.request.post(`/api/stores/${storeId}/sales`, { data: { saleDate, channelName, amount } });
  expect(r.status()).toBe(201);
}

async function apiAddExpense(page: Page, storeId: string, expenseDate: string, name: string, amount: number) {
  const r = await page.request.post(`/api/stores/${storeId}/expenses`, { data: { expenseDate, name, amount } });
  expect(r.status()).toBe(201);
}

async function openMonth(page: Page, storeId: string, query = ''): Promise<void> {
  await page.goto(`/stores/${storeId}/finance${query}`);
  await expect(page.getByRole('heading', { name: '손익', exact: true })).toBeVisible();
}

// 카드: 라벨을 포함하면서 "원" 글자도 든 가장 안쪽 div
const card = (page: Page, label: string) =>
  page
    .locator('div')
    .filter({ has: page.getByText(label, { exact: true }), hasText: '원' })
    .last();

const viewButton = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

test.describe.configure({ mode: 'serial' });

test.describe('월별 손익 화면 (06-3)', () => {
  let storeId: string;
  let today: string;
  let thisMonth: string;
  let lastMonth: string;

  test.beforeEach(async ({ page }) => {
    await loginAsTestOwner(page);
    storeId = await resetStore(page);
    today = todayIso();
    thisMonth = today.slice(0, 7);
    lastMonth = shiftMonth(thisMonth, -1);
  });

  test.afterEach(async ({ page }) => {
    const list = await page.request.get('/api/stores');
    const stores: { id: string }[] = await list.json();
    for (const s of stores) await page.request.delete(`/api/stores/${s.id}`);
  });

  test('13: "/finance" → 월별 손익(일별 입력으로 안 감), 탭 강조, 상단 카드 3개 문구', async ({ page }) => {
    await page.goto(`/stores/${storeId}/finance`);

    await expect(page.getByRole('heading', { name: '손익', exact: true })).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`/stores/${storeId}/finance(\\?.*)?$`));
    await expect(page.getByRole('link', { name: '손익', exact: true })).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('link', { name: '월별 손익', exact: true })).toHaveAttribute('aria-current', 'page');
    for (const label of ['이번 달 매출', '이번 달 지출', '순수익']) {
      await expect(page.getByText(label, { exact: true }).first()).toBeVisible();
    }
    await expect(page.getByText('1일부터 오늘까지', { exact: true })).toBeVisible();
    await expect(page.getByText('고정비 · 인건비 · 기타 지출 포함', { exact: true })).toBeVisible();
    await expect(page.getByText('매출 − 지출', { exact: true })).toBeVisible();
  });

  test('14: 이번 달 매출 입력 후 → 달력 오늘 칸 순수익·매출·지출, 주 합계, 오늘 칸 파란 테두리', async ({ page }) => {
    await apiAddSale(page, storeId, today, '매장', 648000);
    await apiAddExpense(page, storeId, today, '포장재', 9000);
    await openMonth(page, storeId);

    await expect(card(page, '이번 달 매출')).toContainText('648,000');
    await expect(card(page, '이번 달 지출')).toContainText('9,000');
    await expect(card(page, '순수익')).toContainText('639,000');
    for (const head of ['월', '화', '수', '목', '금', '토', '일', '주 합계']) {
      await expect(page.getByText(head, { exact: true }).first()).toBeVisible();
    }
    await expect(page.getByText('매출 648,000', { exact: true })).toBeVisible();
    await expect(page.getByText('지출 9,000', { exact: true })).toBeVisible();
    await expect(page.getByText(`${weekIndexOf(today)}주차`, { exact: true })).toBeVisible();
    await expect(page.getByText('639,000', { exact: true })).toHaveCount(2); // 오늘 칸, 주 합계 칸
    await expect(page.locator('[class*="border-primary"]').filter({ hasText: '매출 648,000' }).first()).toBeVisible();
    await expect(viewButton(page, '달력으로 보기')).toHaveAttribute('aria-pressed', 'true');
    await page.screenshot({ path: `${SHOT_DIR}/finance-month-calendar.png`, fullPage: true });
  });

  test('15: 달력 칸 클릭 → 그날 일별 입력(FIN-04)', async ({ page }) => {
    await apiAddSale(page, storeId, today, '매장', 648000);
    await openMonth(page, storeId);

    await page.getByText('매출 648,000', { exact: true }).click();

    await expect(page).toHaveURL(new RegExp(`/stores/${storeId}/finance/${today}$`));
    await expect(page.getByRole('button', { name: monthDay(today) })).toBeVisible();
  });

  test('16: "표로 보기" → 표 머리에 채널 이름·소계 줄·"합계", URL view=table. "지출 내역" → 지출 줄·합계 두 줄', async ({ page }) => {
    await apiAddSale(page, storeId, today, '매장', 648000);
    await apiAddSale(page, storeId, today, '배민', 289000);
    await apiAddExpense(page, storeId, today, '포장재', 9000);
    await openMonth(page, storeId);

    await viewButton(page, '표로 보기').click();

    await expect(page).toHaveURL(/view=table/);
    await expect(viewButton(page, '표로 보기')).toHaveAttribute('aria-pressed', 'true');
    for (const head of ['날짜', '매장', '배민', '매출 합', '지출', '순수익']) {
      await expect(page.getByRole('columnheader', { name: head, exact: true })).toBeVisible();
    }
    const dayRow = page.getByRole('row').filter({ hasText: monthDay(today) });
    await expect(dayRow).toContainText('648,000');
    await expect(dayRow).toContainText('289,000');
    await expect(dayRow).toContainText('937,000');
    await expect(dayRow).toContainText('928,000');
    await expect(page.getByRole('row').filter({ hasText: `${weekIndexOf(today)}주차 소계 (진행 중)` })).toBeVisible();
    await expect(page.getByRole('row').filter({ hasText: '합계' })).toContainText('928,000');
    await expect(page.getByRole('button', { name: '엑셀로 내려받기' }).or(page.getByRole('link', { name: '엑셀로 내려받기' }))).toBeVisible();
    await page.screenshot({ path: `${SHOT_DIR}/finance-month-table.png`, fullPage: true });

    await viewButton(page, '지출 내역').click();

    await expect(page).toHaveURL(/view=expenses/);
    await expect(viewButton(page, '지출 내역')).toHaveAttribute('aria-pressed', 'true');
    for (const head of ['지출일', '항목', '금액']) {
      await expect(page.getByRole('columnheader', { name: head, exact: true })).toBeVisible();
    }
    const expenseRow = page.getByRole('row').filter({ hasText: '포장재' });
    await expect(expenseRow).toContainText(monthDay(today));
    await expect(expenseRow).toContainText('9,000원');
    await expect(page.getByText('직접 입력한 지출', { exact: true })).toBeVisible();
    await expect(page.getByText('고정비·인건비 포함', { exact: true })).toBeVisible();
    await expect(page.getByText('고정비 0원 · 인건비 0원', { exact: true })).toBeVisible();
    await page.screenshot({ path: `${SHOT_DIR}/finance-month-expenses.png`, fullPage: true });

    await viewButton(page, '달력으로 보기').click();
    await expect(viewButton(page, '달력으로 보기')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByText('매출 937,000', { exact: true }).first()).toBeVisible();
  });

  test('17: ‹ › 달 이동(URL month·제목), 제목 → CMP-03 → 다른 달 선택 → 이동', async ({ page }) => {
    await openMonth(page, storeId);
    const [y, m] = thisMonth.split('-').map(Number);
    const title = (month: string) => page.getByRole('button', { name: `${month.slice(0, 4)}년 ${Number(month.slice(5))}월` });
    await expect(title(thisMonth)).toBeVisible();

    await page.getByRole('button', { name: '이전 달', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`month=${lastMonth}`));
    await expect(title(lastMonth)).toBeVisible();

    await page.getByRole('button', { name: '다음 달', exact: true }).click();
    await expect(title(thisMonth)).toBeVisible();

    await title(thisMonth).click();
    await expect(page.getByText(`${y}년`, { exact: true })).toBeVisible();
    await page.screenshot({ path: `${SHOT_DIR}/finance-month-picker.png`, fullPage: true });
    await page.getByRole('button', { name: '이전 연도', exact: true }).click();
    await expect(page.getByText(`${y - 1}년`, { exact: true })).toBeVisible();
    await page.getByRole('button', { name: '다음 연도', exact: true }).click();
    // Esc 로 닫힘
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: '1월', exact: true })).toHaveCount(0);

    const pick = m === 1 ? 2 : 1;
    const target = `${y}-${pad(pick)}`;
    await title(thisMonth).click();
    await page.getByRole('button', { name: `${pick}월`, exact: true }).click();

    await expect(page).toHaveURL(new RegExp(`month=${target}`));
    await expect(title(target)).toBeVisible();
    await expect(page.getByRole('button', { name: `${pick}월`, exact: true })).toHaveCount(0); // 닫힘
  });

  test('18: "오늘 입력"·"지출 추가" → 오늘 FIN-04, 지출 내역 "수정" → 그날 FIN-04', async ({ page }) => {
    await apiAddExpense(page, storeId, today, '포장재', 9000);
    const todayUrl = new RegExp(`/stores/${storeId}/finance/${today}$`);

    await openMonth(page, storeId);
    await page.getByText('오늘 입력', { exact: true }).click();
    await expect(page).toHaveURL(todayUrl);

    await openMonth(page, storeId, '?view=expenses');
    await page.getByText('지출 추가', { exact: true }).click();
    await expect(page).toHaveURL(todayUrl);

    await openMonth(page, storeId, '?view=expenses');
    await page.getByRole('row').filter({ hasText: '포장재' }).getByText('수정', { exact: true }).click();
    await expect(page).toHaveURL(todayUrl);
  });

  test('19: "엑셀로 내려받기" → 다운로드 파일 이름 "손익-YYYY-MM.csv"', async ({ page }) => {
    await apiAddSale(page, storeId, today, '매장', 648000);
    await openMonth(page, storeId, '?view=table');

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByText('엑셀로 내려받기').click(),
    ]);

    expect(download.suggestedFilename()).toBe(`손익-${thisMonth}.csv`);
  });

  test('19-1: 지난달 보기에서 내려받기 → 파일 이름이 고른 달', async ({ page }) => {
    await apiAddSale(page, storeId, `${lastMonth}-03`, '매장', 1000);
    await openMonth(page, storeId, `?month=${lastMonth}&view=table`);

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByText('엑셀로 내려받기').click(),
    ]);

    expect(download.suggestedFilename()).toBe(`손익-${lastMonth}.csv`);
  });

  test('20: 비율 카드: 채널 비율 줄, "매출 100원은 어디로" 네 줄, 지난달 한 달 줄', async ({ page }) => {
    await apiAddSale(page, storeId, today, '매장', 800000);
    await apiAddSale(page, storeId, today, '배민', 200000);
    await apiAddExpense(page, storeId, today, '재료', 50000);
    await apiAddSale(page, storeId, `${lastMonth}-03`, '매장', 300000);
    await apiAddSale(page, storeId, `${lastMonth}-03`, '배민', 100000);
    await openMonth(page, storeId);
    const lastLabel = `${Number(lastMonth.slice(5))}월`;

    await expect(page.getByText('매출 구성', { exact: true })).toBeVisible();
    await expect(page.getByText('이번 달 채널별 비중', { exact: true })).toBeVisible();
    await expect(page.getByText(/매장.*80(\.0)?%.*800,000/).first()).toBeVisible();
    await expect(page.getByText(/배민.*20(\.0)?%.*200,000/).first()).toBeVisible();
    await expect(page.getByText(new RegExp(`${lastLabel} 한 달: 매장 75(\\.0)?% · 배민 25(\\.0)?%`)).first()).toBeVisible();

    await expect(page.getByText('매출 100원은 어디로', { exact: true })).toBeVisible();
    await expect(page.getByText('이번 달 매출 대비 비율', { exact: true })).toBeVisible();
    await expect(page.getByText(/고정비.*0(\.0)?%/).first()).toBeVisible();
    await expect(page.getByText(/인건비.*0(\.0)?%/).first()).toBeVisible();
    await expect(page.getByText(/기타 지출.*5(\.0)?%.*50,000/).first()).toBeVisible();
    await expect(page.getByText(/순수익.*95(\.0)?%.*950,000/).first()).toBeVisible();
    await expect(page.getByText(new RegExp(`${lastLabel} 한 달: 고정비`)).first()).toBeVisible();
  });

  test('20-1: 매출 0 이면 비율 "—", 지난달 매출 0 이면 "N월 한 달" 줄 숨김', async ({ page }) => {
    await apiAddExpense(page, storeId, today, '재료', 5000);
    await openMonth(page, storeId);
    const lastLabel = `${Number(lastMonth.slice(5))}월`;

    await expect(page.getByText('매출 100원은 어디로', { exact: true })).toBeVisible();
    await expect(page.getByText('—', { exact: true }).first()).toBeVisible();
    await expect(page.getByText(new RegExp(`${lastLabel} 한 달`))).toHaveCount(0);
  });
});
