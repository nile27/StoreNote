import { expect, test, type Page } from '@playwright/test';
import { loginAsTestOwner } from './helpers';

// 구매 필요 카드·전체 보기 모달·복사 (명세 05-2 기준 6~13, INV-01, INV-02, MOD-INV-02)
const SHOT_DIR = 'test-results/screens';
const COPY_TEXT = '깍두기 14kg\n포장 용기 180개';

test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

async function resetStore(page: Page): Promise<string> {
  const list = await page.request.get('/api/stores');
  expect(list.status()).toBe(200);
  const stores: { id: string }[] = await list.json();
  for (const s of stores) {
    const del = await page.request.delete(`/api/stores/${s.id}`);
    expect(del.status()).toBe(204);
  }
  const created = await page.request.post('/api/stores', { data: { name: '구매 목록 테스트 매장' } });
  expect(created.status()).toBe(201);
  return ((await created.json()) as { id: string }).id;
}

async function apiAddItem(
  page: Page,
  storeId: string,
  data: { name: string; unit?: string; baseQty: number; currentQty: number },
): Promise<void> {
  const r = await page.request.post(`/api/stores/${storeId}/items`, { data: { unit: '개', ...data } });
  expect(r.status()).toBe(201);
}

// 깍두기(kg) 기준 20·남은 6 → 14kg, 포장 용기(개) 기준 200·남은 20 → 180개
async function addTwoNeeded(page: Page, storeId: string): Promise<void> {
  await apiAddItem(page, storeId, { name: '깍두기', unit: 'kg', baseQty: 20, currentQty: 6 });
  await apiAddItem(page, storeId, { name: '포장 용기', unit: '개', baseQty: 200, currentQty: 20 });
}

async function openInventory(page: Page, storeId: string): Promise<void> {
  await page.goto(`/stores/${storeId}/inventory`);
}

// 위쪽 카드: heading "구매 필요 물품" 을 가진 section
const card = (page: Page) =>
  page.locator('section').filter({ has: page.getByRole('heading', { name: '구매 필요 물품', exact: true }) });

test.describe.configure({ mode: 'serial' });

test.describe('구매 필요 카드·전체 보기 (05-2)', () => {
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

  test('6: 구매 필요 2개 → 카드 "구매 필요 물품"·"2개", 칩 이름 2개, "외" 없음', async ({ page }) => {
    await addTwoNeeded(page, storeId);
    await apiAddItem(page, storeId, { name: '충분 품목', baseQty: 10, currentQty: 12 });
    await openInventory(page, storeId);

    await expect(card(page)).toBeVisible();
    await expect(card(page).getByText('2개', { exact: true })).toBeVisible();
    await expect(card(page).getByText('깍두기', { exact: true })).toBeVisible();
    await expect(card(page).getByText('포장 용기', { exact: true })).toBeVisible();
    await expect(card(page).getByText('충분 품목')).toHaveCount(0);
    await expect(card(page).getByText(/^외 /)).toHaveCount(0);
    await expect(card(page).getByRole('button', { name: '전체 보기' })).toBeVisible();
  });

  test('7: 구매 필요 12개 → 칩 10개 + "외 2개"', async ({ page }) => {
    for (let i = 1; i <= 12; i++) {
      await apiAddItem(page, storeId, { name: `품목${String(i).padStart(2, '0')}`, baseQty: 10, currentQty: 1 });
    }
    await openInventory(page, storeId);

    await expect(card(page).getByText('12개', { exact: true })).toBeVisible();
    for (let i = 1; i <= 10; i++) {
      await expect(card(page).getByText(`품목${String(i).padStart(2, '0')}`, { exact: true })).toBeVisible();
    }
    await expect(card(page).getByText('품목11', { exact: true })).toHaveCount(0);
    await expect(card(page).getByText('품목12', { exact: true })).toHaveCount(0);
    await expect(card(page).getByText('외 2개', { exact: true })).toBeVisible();
    await page.screenshot({ path: `${SHOT_DIR}/purchase-card.png`, fullPage: true });
  });

  test('8: 구매 필요 0개(품목은 있음) → 카드 없음', async ({ page }) => {
    await apiAddItem(page, storeId, { name: '충분 품목', baseQty: 10, currentQty: 12 });
    await openInventory(page, storeId);

    await expect(page.getByText('전체 1개', { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: '구매 필요 물품', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: '전체 보기' })).toHaveCount(0);
  });

  test('9: "전체 보기" → 모달 "구매 필요 물품 2개", 표 머리 4개, 줄 값 "6kg"·"20kg"·"14kg"', async ({ page }) => {
    await addTwoNeeded(page, storeId);
    await openInventory(page, storeId);

    await card(page).getByRole('button', { name: '전체 보기' }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText('구매 필요 물품 2개', { exact: true })).toBeVisible();
    for (const head of ['품목', '남은 수량', '기준 재고', '사야 할 양']) {
      await expect(dialog.getByRole('columnheader', { name: head, exact: true })).toBeVisible();
    }
    const row = dialog.getByRole('row').filter({ hasText: '깍두기' });
    await expect(row.getByText('6kg', { exact: true })).toBeVisible();
    await expect(row.getByText('20kg', { exact: true })).toBeVisible();
    await expect(row.getByText('14kg', { exact: true })).toBeVisible();
    const row2 = dialog.getByRole('row').filter({ hasText: '포장 용기' });
    await expect(row2.getByText('180개', { exact: true })).toBeVisible();
    await expect(dialog.getByRole('button', { name: '복사', exact: true })).toBeVisible();
    await expect(dialog.getByRole('button', { name: '닫기', exact: true }).last()).toBeVisible();
    await page.screenshot({ path: `${SHOT_DIR}/purchase-modal.png`, fullPage: true });
  });

  test('10: "복사" → 클립보드 "이름 양단위" 줄바꿈 형식, "복사했어요" → 2초 뒤 "복사"', async ({ page }) => {
    await addTwoNeeded(page, storeId);
    await page.clock.install();
    await openInventory(page, storeId);
    await card(page).getByRole('button', { name: '전체 보기' }).click();
    const dialog = page.getByRole('dialog');

    await dialog.getByRole('button', { name: '복사', exact: true }).click();

    await expect(dialog.getByRole('button', { name: '복사했어요', exact: true })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(COPY_TEXT);
    await page.clock.fastForward(2100);
    await expect(dialog.getByRole('button', { name: '복사', exact: true })).toBeVisible();
    await expect(dialog.getByRole('button', { name: '복사했어요', exact: true })).toHaveCount(0);
  });

  test('11: "닫기"·X·Esc → 모달 닫힘', async ({ page }) => {
    await addTwoNeeded(page, storeId);
    await openInventory(page, storeId);
    const open = async () => {
      await card(page).getByRole('button', { name: '전체 보기' }).click();
      await expect(page.getByRole('dialog')).toBeVisible();
    };

    await open();
    await page.getByRole('dialog').getByRole('button', { name: '닫기', exact: true }).last().click();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    await open();
    await page.getByRole('dialog').getByRole('button', { name: '닫기', exact: true }).first().click();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    await open();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('12: 품목 표에서 남은 수량을 기준 이상으로 저장 → 카드 개수·칩 즉시 갱신', async ({ page }) => {
    await addTwoNeeded(page, storeId);
    await openInventory(page, storeId);
    await expect(card(page).getByText('2개', { exact: true })).toBeVisible();

    await page.getByRole('row').filter({ hasText: '깍두기' }).getByRole('button', { name: '수정', exact: true }).click();
    const edit = page.getByRole('row').filter({ has: page.getByRole('button', { name: '저장', exact: true }) });
    await edit.getByLabel('남은 수량', { exact: true }).fill('20');
    await edit.getByRole('button', { name: '저장', exact: true }).click();

    await expect(card(page).getByText('1개', { exact: true })).toBeVisible();
    await expect(card(page).getByText('깍두기', { exact: true })).toHaveCount(0);
    await expect(card(page).getByText('포장 용기', { exact: true })).toBeVisible();
  });
});
