import { expect, test, type Page } from '@playwright/test';
import { loginAsTestOwner } from './helpers';

// 손익 고정비 화면 (명세 06-2 기준 15~24, FIN-05, FIN-06, FIN-08, MOD-FIN-03)
const SHOT_DIR = 'test-results/screens';
const NAME_ERROR = '항목 이름을 입력해야 저장할 수 있어요';
const UNDERLINE = /border-b-2/;

// 서버와 같은 기준의 오늘(Asia/Seoul)
function todayIso(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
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
  const created = await page.request.post('/api/stores', { data: { name: '고정비 테스트 매장' } });
  expect(created.status()).toBe(201);
  return ((await created.json()) as { id: string }).id;
}

async function apiAddCost(
  page: Page,
  storeId: string,
  data: { name: string; amount: number; cycle: 'MONTHLY' | 'WEEKLY' | 'DAILY'; dueDay: number | null },
): Promise<void> {
  const r = await page.request.post(`/api/stores/${storeId}/fixed-costs`, { data });
  expect(r.status()).toBe(201);
}

async function openFixed(page: Page, storeId: string): Promise<void> {
  await page.goto(`/stores/${storeId}/finance/fixed`);
  await expect(page.getByRole('heading', { name: '손익', exact: true })).toBeVisible();
}

// 보기 줄은 이름 글자로, 수정 줄은 입력 값이라 "저장" 버튼으로 찾음
const viewRow = (page: Page, name: string) => page.getByRole('row').filter({ hasText: name });
const editRow = (page: Page) =>
  page.getByRole('row').filter({ has: page.getByRole('button', { name: '저장', exact: true }) });
const laborRow = (page: Page) => page.getByRole('row').filter({ hasText: '근무시간 × 시급' });

const nameInput = (page: Page) => page.getByPlaceholder('항목 이름을 입력하세요');
const amountInput = (page: Page) => page.getByPlaceholder('0', { exact: true });
const saveButton = (page: Page) => page.getByRole('button', { name: '저장', exact: true });
const cancelButton = (page: Page) => page.getByRole('button', { name: '취소', exact: true });
const editButtons = (page: Page) => page.getByRole('button', { name: '수정', exact: true });
const addButton = (page: Page) => page.getByRole('button', { name: '고정비 추가', exact: true });
// 수정 줄의 select: 주기, 발생일 순서
const selects = (page: Page) => editRow(page).getByRole('combobox');
const selectedText = (select: ReturnType<typeof selects>) => select.locator('option:checked');

const summaryCard = (page: Page, label: string) =>
  page
    .locator('div')
    .filter({ has: page.getByText(label, { exact: true }), hasText: '원' })
    .last();

test.describe.configure({ mode: 'serial' });

test.describe('고정비 화면 (06-2)', () => {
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

  test('15: 고정비 0개 → FIN-06 빈 상태, "첫 고정비 추가하기" → 새 줄 (인건비 줄 위)', async ({ page }) => {
    await openFixed(page, storeId);

    await expect(page.getByText('등록된 고정비가 없어요', { exact: true })).toBeVisible();
    await expect(
      page.getByText('월세, 발주, 배달 대행비처럼 주기마다 나가는 돈을 등록해 두세요.', { exact: true }),
    ).toBeVisible();
    await page.screenshot({ path: `${SHOT_DIR}/fixed-costs-empty.png`, fullPage: true });

    await page.getByRole('button', { name: '첫 고정비 추가하기' }).click();

    await expect(page.getByText('등록된 고정비가 없어요')).toHaveCount(0);
    for (const head of ['항목', '주기', '발생일', '금액', '관리']) {
      await expect(page.getByRole('columnheader', { name: head, exact: true })).toBeVisible();
    }
    await expect(nameInput(page)).toBeVisible();
    await expect(laborRow(page)).toBeVisible();
    const newBox = await editRow(page).boundingBox();
    const laborBox = await laborRow(page).boundingBox();
    expect(newBox!.y).toBeLessThan(laborBox!.y);
  });

  test('16: 새 줄 이름 비면 저장 잠금·빨간 테두리·문구, 매주·수요일·금액 저장 → "주" 배지·"매주 수요일"·금액', async ({ page }) => {
    await apiAddCost(page, storeId, { name: '월세', amount: 2200000, cycle: 'MONTHLY', dueDay: 25 });
    await openFixed(page, storeId);

    await addButton(page).click();

    await expect(cancelButton(page)).toBeVisible();
    await expect(page.getByRole('button', { name: '삭제', exact: true })).toHaveCount(0);
    await expect(saveButton(page)).toBeDisabled();
    await expect(nameInput(page)).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByText(NAME_ERROR, { exact: true })).toBeVisible();
    await expect(selectedText(selects(page).nth(0))).toHaveText('매월');
    await expect(selectedText(selects(page).nth(1))).toHaveText('1일');
    await page.screenshot({ path: `${SHOT_DIR}/fixed-costs-add-row.png`, fullPage: true });

    await nameInput(page).fill('발주');
    await selects(page).nth(0).selectOption({ label: '매주' });
    await selects(page).nth(1).selectOption({ label: '수요일' });
    await amountInput(page).fill('300000');
    await expect(nameInput(page)).not.toHaveAttribute('aria-invalid', 'true');
    await expect(saveButton(page)).toBeEnabled();
    await saveButton(page).click();

    await expect(editRow(page)).toHaveCount(0);
    const saved = viewRow(page, '발주');
    await expect(saved.getByText('주', { exact: true })).toBeVisible();
    await expect(saved.getByText('매주 수요일', { exact: true })).toBeVisible();
    await expect(saved.getByText('300,000원', { exact: true })).toBeVisible();
  });

  test('17: 주기 매일 → 발생일 select 없음·"매일" 글자, 매월 → "1일" 기본, 매주 → "월요일" 기본', async ({ page }) => {
    await apiAddCost(page, storeId, { name: '월세', amount: 2200000, cycle: 'MONTHLY', dueDay: 25 });
    await openFixed(page, storeId);
    await addButton(page).click();

    await expect(selects(page)).toHaveCount(2);
    await expect(selectedText(selects(page).nth(1))).toHaveText('1일');

    await selects(page).nth(0).selectOption({ label: '매주' });
    await expect(selectedText(selects(page).nth(1))).toHaveText('월요일');

    await selects(page).nth(0).selectOption({ label: '매일' });
    await expect(selects(page)).toHaveCount(1);
    // 주기 select 의 <option>매일</option> 은 제외, 발생일 자리 글자만
    await expect(editRow(page).getByText('매일', { exact: true }).and(page.locator(':not(option)'))).toBeVisible();

    await selects(page).nth(0).selectOption({ label: '매월' });
    await expect(selects(page)).toHaveCount(2);
    await expect(selectedText(selects(page).nth(1))).toHaveText('1일');
  });

  test('18: 줄이 열려 있으면 다른 "수정"·"고정비 추가" disabled, 닫으면 풀림', async ({ page }) => {
    await apiAddCost(page, storeId, { name: '월세', amount: 2200000, cycle: 'MONTHLY', dueDay: 25 });
    await apiAddCost(page, storeId, { name: '발주', amount: 300000, cycle: 'WEEKLY', dueDay: 1 });
    await openFixed(page, storeId);
    await expect(editButtons(page)).toHaveCount(2);

    async function expectLocked(locked: boolean) {
      const check = (l: ReturnType<Page['getByRole']>) => (locked ? expect(l).toBeDisabled() : expect(l).toBeEnabled());
      await check(addButton(page));
      const count = await editButtons(page).count();
      for (let i = 0; i < count; i++) await check(editButtons(page).nth(i));
    }

    await addButton(page).click();
    await expect(saveButton(page)).toBeVisible();
    await expectLocked(true);
    await cancelButton(page).click();
    await expect(saveButton(page)).toHaveCount(0);
    await expect(editButtons(page)).toHaveCount(2);
    await expectLocked(false);

    await editButtons(page).first().click();
    await expect(saveButton(page)).toBeVisible();
    await expectLocked(true);
    await cancelButton(page).click();
    await expect(saveButton(page)).toHaveCount(0);
    await expectLocked(false);
  });

  test('19: "수정" → 금액 바꿔 저장 → 반영, 같은 자리 유지', async ({ page }) => {
    await apiAddCost(page, storeId, { name: '월세', amount: 2200000, cycle: 'MONTHLY', dueDay: 25 });
    await apiAddCost(page, storeId, { name: '발주', amount: 300000, cycle: 'WEEKLY', dueDay: 1 });
    await openFixed(page, storeId);
    await expect(viewRow(page, '월세').getByText('매월 25일', { exact: true })).toBeVisible();

    await editButtons(page).first().click();
    await expect(nameInput(page)).toHaveValue('월세');
    await expect(amountInput(page)).toHaveValue('2,200,000');
    await expect(page.getByRole('button', { name: '삭제', exact: true })).toHaveCount(1);
    await page.screenshot({ path: `${SHOT_DIR}/fixed-costs-edit-row.png`, fullPage: true });

    await amountInput(page).fill('2500000');
    await saveButton(page).click();

    await expect(editRow(page)).toHaveCount(0);
    await expect(viewRow(page, '월세').getByText('2,500,000원', { exact: true })).toBeVisible();
    await expect(page.getByText('2,200,000원', { exact: true })).toHaveCount(0);
    // 목록 순서 유지: 월세가 발주보다 위
    const a = await viewRow(page, '월세').boundingBox();
    const b = await viewRow(page, '발주').boundingBox();
    expect(a!.y).toBeLessThan(b!.y);
  });

  test('20: 수정 줄 "삭제" → 모달 "월세를 삭제할까요?"·문구, "취소"는 그대로, "삭제" → 줄 사라짐', async ({ page }) => {
    await apiAddCost(page, storeId, { name: '월세', amount: 2200000, cycle: 'MONTHLY', dueDay: 25 });
    await apiAddCost(page, storeId, { name: '발주', amount: 300000, cycle: 'WEEKLY', dueDay: 1 });
    await openFixed(page, storeId);

    await editButtons(page).first().click();
    await page.getByRole('button', { name: '삭제', exact: true }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText('월세를 삭제할까요?', { exact: true })).toBeVisible();
    await expect(
      dialog.getByText('앞으로 지출에 자동으로 잡히지 않아요. 이미 잡힌 지출은 남아요.', { exact: true }),
    ).toBeVisible();
    await page.screenshot({ path: `${SHOT_DIR}/fixed-costs-delete-modal.png`, fullPage: true });

    await dialog.getByRole('button', { name: '취소', exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(nameInput(page)).toHaveValue('월세');

    await page.getByRole('button', { name: '삭제', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: '삭제', exact: true }).click();

    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(viewRow(page, '월세')).toHaveCount(0);
    await expect(viewRow(page, '발주')).toHaveCount(1);
  });

  test('21: 인건비 줄(자동·스케줄표 근무일·근무시간 × 시급, 수정 없음) → "스케줄표" 링크 → /schedule', async ({ page }) => {
    await apiAddCost(page, storeId, { name: '월세', amount: 2200000, cycle: 'MONTHLY', dueDay: 25 });
    await openFixed(page, storeId);

    const row = laborRow(page);
    await expect(row.getByText('인건비', { exact: true })).toBeVisible();
    await expect(row.getByText('자동', { exact: true })).toBeVisible();
    await expect(row.getByText('스케줄표 근무일', { exact: true })).toBeVisible();
    await expect(row.getByRole('button', { name: '수정', exact: true })).toHaveCount(0);

    await row.getByRole('link', { name: '스케줄표', exact: true }).click();

    await expect(page).toHaveURL(new RegExp(`/stores/${storeId}/schedule$`));
  });

  test('22: 매일 35,000 고정비 추가 후 오늘 일별 입력 → "오늘 지출" 35,000원', async ({ page }) => {
    await openFixed(page, storeId);
    await page.getByRole('button', { name: '첫 고정비 추가하기' }).click();
    await nameInput(page).fill('배달 대행');
    await selects(page).nth(0).selectOption({ label: '매일' });
    await amountInput(page).fill('35000');
    await saveButton(page).click();
    await expect(editRow(page)).toHaveCount(0);
    await expect(viewRow(page, '배달 대행').getByText('매일', { exact: true })).toBeVisible();

    await page.goto(`/stores/${storeId}/finance/${todayIso()}`);

    await expect(summaryCard(page, '오늘 지출')).toContainText('35,000원');
    await expect(summaryCard(page, '오늘 순수익')).toContainText('-35,000원');
  });

  test('23: 탭 밑줄: 손익 "고정비"·스케줄표 "대시보드" 활성 탭에 밑줄 클래스, 비활성 탭에는 없음', async ({ page }) => {
    await openFixed(page, storeId);
    const active = page.getByRole('link', { name: '고정비', exact: true });
    await expect(active).toHaveAttribute('aria-current', 'page');
    await expect(active).toHaveClass(UNDERLINE);
    await expect(page.getByRole('link', { name: '월별 손익', exact: true })).not.toHaveClass(UNDERLINE);

    await page.goto(`/stores/${storeId}/schedule`);
    const dash = page.getByRole('link', { name: '대시보드', exact: true });
    await expect(dash).toHaveAttribute('aria-current', 'page');
    await expect(dash).toHaveClass(UNDERLINE);
    await expect(page.getByRole('main').getByRole('navigation').getByRole('link', { name: '정시 스케줄표', exact: true })).not.toHaveClass(UNDERLINE);
  });
});
