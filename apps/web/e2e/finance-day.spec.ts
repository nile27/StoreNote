import { expect, test, type Page } from '@playwright/test';
import { loginAsTestOwner } from './helpers';

// 손익 일별 입력 화면 (명세 06-1 기준 9~16, FIN-04, FIN-07, MOD-FIN-04, CMP-02)
const SHOT_DIR = 'test-results/screens';
const WEEKDAY_NAMES = ['일', '월', '화', '수', '목', '금', '토'];
const NAME_ERROR = '이름을 입력해야 저장할 수 있어요';

const pad = (n: number) => String(n).padStart(2, '0');
const won = (n: number) => `${n.toLocaleString('en-US')}원`;

// 실제 오늘(Asia/Seoul). 시간 고정 안 함
function todayIso(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function addDays(iso: string, delta: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + delta));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

// "12월 10일 (목)"
function monthDay(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return `${m}월 ${d}일 (${WEEKDAY_NAMES[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]})`;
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
  const created = await page.request.post('/api/stores', { data: { name: '손익 테스트 매장' } });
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

async function openDay(page: Page, storeId: string, date: string): Promise<void> {
  await page.goto(`/stores/${storeId}/finance/${date}`);
  await expect(page.getByRole('button', { name: monthDay(date) })).toBeVisible();
}

// 요약 카드: 라벨을 포함한 가장 안쪽 div (금액 글자 포함)
const summaryCard = (page: Page, label: string) =>
  page
    .locator('div')
    .filter({ has: page.getByText(label, { exact: true }), hasText: '원' })
    .last();

// 한 번에 한 줄만 열리므로 편집 입력·버튼은 페이지 전체에서 하나
const nameInput = (page: Page) => page.getByPlaceholder('이름을 입력하세요');
const amountInput = (page: Page) => page.getByPlaceholder('0', { exact: true });
const saveButton = (page: Page) => page.getByRole('button', { name: '저장', exact: true });
const cancelButton = (page: Page) => page.getByRole('button', { name: '취소', exact: true });
const editButtons = (page: Page) => page.getByRole('button', { name: '수정', exact: true });
const addSaleButton = (page: Page) => page.getByRole('button', { name: '+ 채널 추가', exact: true });
const addExpenseButton = (page: Page) => page.getByRole('button', { name: '+ 지출 추가', exact: true });

test.describe.configure({ mode: 'serial' });

test.describe('손익 일별 입력 화면 (06-1)', () => {
  let storeId: string;
  let today: string;

  test.beforeEach(async ({ page }) => {
    await loginAsTestOwner(page);
    storeId = await resetStore(page);
    today = todayIso();
  });

  test.afterEach(async ({ page }) => {
    const list = await page.request.get('/api/stores');
    const stores: { id: string }[] = await list.json();
    for (const s of stores) await page.request.delete(`/api/stores/${s.id}`);
  });

  test('9: "/finance" → 오늘 일별 입력, 제목 오늘 날짜, 상단 메뉴 "손익" 강조', async ({ page }) => {
    await page.goto(`/stores/${storeId}/finance`);

    await expect(page).toHaveURL(new RegExp(`/stores/${storeId}/finance/${today}$`));
    await expect(page.getByRole('button', { name: monthDay(today) })).toBeVisible();
    await expect(page.getByRole('heading', { name: '손익', exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: '손익', exact: true })).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('link', { name: '월별 손익', exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: '고정비', exact: true })).toBeVisible();
    for (const label of ['오늘 매출', '오늘 지출', '오늘 순수익', '채널별 매출', '기타 지출']) {
      await expect(page.getByText(label, { exact: true })).toBeVisible();
    }
    await expect(page.getByText('그날 지출한 돈', { exact: true })).toBeVisible();
  });

  test('9-1: 날짜가 실제 날짜가 아니면 오늘로 이동', async ({ page }) => {
    await page.goto(`/stores/${storeId}/finance/2026-02-30`);

    await expect(page).toHaveURL(new RegExp(`/stores/${storeId}/finance/${today}$`));
    await expect(page.getByRole('button', { name: monthDay(today) })).toBeVisible();
  });

  test('10: "+ 채널 추가" 새 줄 → 이름 비면 저장 잠금·빨간 테두리·문구, 입력 후 저장 → 보기 줄, "오늘 매출" 반영', async ({ page }) => {
    await apiAddSale(page, storeId, today, '매장', 648000);
    await openDay(page, storeId, today);
    await expect(summaryCard(page, '오늘 매출')).toContainText('648,000원');

    await addSaleButton(page).click();

    await expect(nameInput(page)).toBeVisible();
    await expect(amountInput(page)).toBeVisible();
    await expect(cancelButton(page)).toBeVisible();
    await expect(saveButton(page)).toBeDisabled();
    await expect(nameInput(page)).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByText(NAME_ERROR, { exact: true })).toBeVisible();
    await page.screenshot({ path: `${SHOT_DIR}/finance-day-add-row.png`, fullPage: true });

    await nameInput(page).fill('배민');
    await amountInput(page).fill('289000');
    await expect(nameInput(page)).not.toHaveAttribute('aria-invalid', 'true');
    await expect(saveButton(page)).toBeEnabled();
    await saveButton(page).click();

    await expect(saveButton(page)).toHaveCount(0);
    await expect(page.getByText('배민', { exact: true })).toBeVisible();
    await expect(page.getByText(won(289000), { exact: true })).toBeVisible();
    await expect(summaryCard(page, '오늘 매출')).toContainText(won(937000));
    await expect(addSaleButton(page)).toBeEnabled();
  });

  test('11: "+ 지출 추가" 저장 → "오늘 지출"·"오늘 순수익" 서버 값 반영', async ({ page }) => {
    await apiAddSale(page, storeId, today, '매장', 648000);
    await openDay(page, storeId, today);

    await addExpenseButton(page).click();
    await nameInput(page).fill('포장재');
    await amountInput(page).fill('9000');
    await saveButton(page).click();

    await expect(saveButton(page)).toHaveCount(0);
    await expect(page.getByText('포장재', { exact: true })).toBeVisible();
    await expect(summaryCard(page, '오늘 지출')).toContainText(won(9000));
    await expect(summaryCard(page, '오늘 순수익')).toContainText(won(639000));
    await expect(summaryCard(page, '오늘 매출')).toContainText(won(648000));
  });

  test('11-1: 지출이 매출보다 크면 "오늘 순수익" 음수 표시', async ({ page }) => {
    await apiAddExpense(page, storeId, today, '재료', 5000);
    await openDay(page, storeId, today);

    await expect(summaryCard(page, '오늘 순수익')).toContainText('-5,000원');
  });

  test('12: 줄이 열려 있으면 다른 "수정"·두 추가 버튼·‹ › 날짜 제목 disabled, 닫으면 풀림', async ({ page }) => {
    await apiAddSale(page, storeId, today, '매장', 648000);
    await apiAddExpense(page, storeId, today, '포장재', 9000);
    await openDay(page, storeId, today);
    const prev = page.getByRole('button', { name: '전날', exact: true });
    const next = page.getByRole('button', { name: '다음날', exact: true });
    const title = page.getByRole('button', { name: monthDay(today) });

    async function expectLocked(locked: boolean) {
      const check = (l: ReturnType<Page['getByRole']>) => (locked ? expect(l).toBeDisabled() : expect(l).toBeEnabled());
      await check(addSaleButton(page));
      await check(addExpenseButton(page));
      await check(prev);
      await check(next);
      await check(title);
      const count = await editButtons(page).count();
      for (let i = 0; i < count; i++) await check(editButtons(page).nth(i));
    }

    // 새 줄
    await addSaleButton(page).click();
    await expect(saveButton(page)).toBeVisible();
    await expectLocked(true);
    await cancelButton(page).click();
    await expect(saveButton(page)).toHaveCount(0);
    await expect(editButtons(page)).toHaveCount(2);
    await expectLocked(false);

    // 수정 줄
    await editButtons(page).first().click();
    await expect(saveButton(page)).toBeVisible();
    await expectLocked(true);
    await cancelButton(page).click();
    await expect(saveButton(page)).toHaveCount(0);
    await expectLocked(false);
  });

  test('13: "수정" → 금액 바꿔 저장 → 반영, 새 줄에는 "삭제" 없음, 수정 줄에는 있음', async ({ page }) => {
    await apiAddSale(page, storeId, today, '배민', 289000);
    await apiAddSale(page, storeId, today, '매장', 100000); // 합계가 행 금액과 겹치지 않게
    await openDay(page, storeId, today);

    // 새 줄: 삭제 없음
    await addExpenseButton(page).click();
    await expect(saveButton(page)).toBeVisible();
    await expect(page.getByRole('button', { name: '삭제', exact: true })).toHaveCount(0);
    await cancelButton(page).click();

    await editButtons(page).first().click();
    await expect(nameInput(page)).toHaveValue('배민');
    await expect(amountInput(page)).toHaveValue('289,000');
    await expect(page.getByRole('button', { name: '삭제', exact: true })).toHaveCount(1);
    await page.screenshot({ path: `${SHOT_DIR}/finance-day-edit-row.png`, fullPage: true });

    await amountInput(page).fill('300000');
    await saveButton(page).click();

    await expect(saveButton(page)).toHaveCount(0);
    await expect(page.getByText(won(300000), { exact: true })).toBeVisible();
    await expect(page.getByText(won(289000), { exact: true })).toHaveCount(0);
    await expect(summaryCard(page, '오늘 매출')).toContainText(won(400000));
  });

  test('14: 수정 줄 "삭제" → 모달 제목·문구, "취소"는 수정 줄 그대로, "삭제" → 줄 사라짐·요약 재계산', async ({ page }) => {
    await apiAddSale(page, storeId, today, '매장', 648000);
    await apiAddSale(page, storeId, today, '배민', 289000);
    await openDay(page, storeId, today);
    const [, m, d] = today.split('-').map(Number);

    await editButtons(page).nth(1).click();
    await expect(nameInput(page)).toHaveValue('배민');
    await page.getByRole('button', { name: '삭제', exact: true }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText('배민 매출을 삭제할까요?', { exact: true })).toBeVisible();
    await expect(
      dialog.getByText(`${m}월 ${d}일 매출 289,000원이 빠지고, 그날 순수익도 다시 계산돼요.`, { exact: true }),
    ).toBeVisible();
    await page.screenshot({ path: `${SHOT_DIR}/finance-day-delete-modal.png`, fullPage: true });

    await dialog.getByRole('button', { name: '취소', exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(saveButton(page)).toBeVisible();
    await expect(nameInput(page)).toHaveValue('배민');

    await page.getByRole('button', { name: '삭제', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: '삭제', exact: true }).click();

    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(saveButton(page)).toHaveCount(0);
    await expect(page.getByText('배민', { exact: true })).toHaveCount(0);
    await expect(page.getByText('매장', { exact: true })).toBeVisible();
    await expect(summaryCard(page, '오늘 매출')).toContainText(won(648000));
  });

  test('14-1: 지출 줄 삭제 모달은 "{이름} 지출을 삭제할까요?"·"… 지출 {금액}원이 …"', async ({ page }) => {
    await apiAddExpense(page, storeId, today, '포장재', 9000);
    await openDay(page, storeId, today);
    const [, m, d] = today.split('-').map(Number);

    await editButtons(page).first().click();
    await page.getByRole('button', { name: '삭제', exact: true }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText('포장재 지출을 삭제할까요?', { exact: true })).toBeVisible();
    await expect(
      dialog.getByText(`${m}월 ${d}일 지출 9,000원이 빠지고, 그날 순수익도 다시 계산돼요.`, { exact: true }),
    ).toBeVisible();

    await dialog.getByRole('button', { name: '삭제', exact: true }).click();
    await expect(page.getByText('포장재', { exact: true })).toHaveCount(0);
    await expect(summaryCard(page, '오늘 지출')).toContainText(won(0));
  });

  test('15: ‹ → 전날(URL·제목 바뀜, 그날 줄만), › → 다시 오늘, 날짜 제목 → CMP-02 → 날짜 고르기 → 이동', async ({ page }) => {
    const yesterday = addDays(today, -1);
    // 같은 달 안에서 오늘·어제와 다른 날 하나 고름 (달력은 오늘이 속한 달로 열림)
    const [, , todayD] = today.split('-').map(Number);
    const pickDay = todayD > 3 ? 1 : 28;
    const picked = `${today.slice(0, 7)}-${pad(pickDay)}`;
    await apiAddSale(page, storeId, today, '오늘 채널', 100000);
    await apiAddSale(page, storeId, yesterday, '어제 채널', 200000);
    await apiAddSale(page, storeId, picked, '고른 날 채널', 300000);
    await openDay(page, storeId, today);
    await expect(page.getByText('오늘 채널', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: '전날', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/stores/${storeId}/finance/${yesterday}$`));
    await expect(page.getByRole('button', { name: monthDay(yesterday) })).toBeVisible();
    await expect(page.getByText('어제 채널', { exact: true })).toBeVisible();
    await expect(page.getByText('오늘 채널', { exact: true })).toHaveCount(0);

    await page.getByRole('button', { name: '다음날', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/stores/${storeId}/finance/${today}$`));
    await expect(page.getByText('오늘 채널', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: monthDay(today) }).click();
    await page.getByRole('button', { name: String(pickDay), exact: true }).click();
    await page.getByRole('button', { name: '선택', exact: true }).click();

    await expect(page).toHaveURL(new RegExp(`/stores/${storeId}/finance/${picked}$`));
    await expect(page.getByRole('button', { name: monthDay(picked) })).toBeVisible();
    await expect(page.getByText('고른 날 채널', { exact: true })).toBeVisible();
    await expect(page.getByText('오늘 채널', { exact: true })).toHaveCount(0);
  });
});
