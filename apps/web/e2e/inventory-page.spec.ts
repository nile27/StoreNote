import { expect, test, type Page } from '@playwright/test';
import { loginAsTestOwner } from './helpers';

// 재고 필터·검색·페이지, 칸 너비, 복사 실패 (명세 05-3 기준 10~18, INV-02)
const SHOT_DIR = 'test-results/screens';
const EMPTY_RESULT = '조건에 맞는 품목이 없어요.';

async function resetStore(page: Page): Promise<string> {
  const list = await page.request.get('/api/stores');
  expect(list.status()).toBe(200);
  const stores: { id: string }[] = await list.json();
  for (const s of stores) {
    const del = await page.request.delete(`/api/stores/${s.id}`);
    expect(del.status()).toBe(204);
  }
  const created = await page.request.post('/api/stores', { data: { name: '재고 페이지 테스트 매장' } });
  expect(created.status()).toBe(201);
  return ((await created.json()) as { id: string }).id;
}

type Seed = { name: string; need: boolean };

// 만든 순서대로 순차 생성. need 이면 기준 10·남은 1, 아니면 기준 10·남은 10
async function seed(page: Page, storeId: string, items: Seed[]): Promise<void> {
  for (const it of items) {
    const r = await page.request.post(`/api/stores/${storeId}/items`, {
      data: { name: it.name, unit: '개', baseQty: 10, currentQty: it.need ? 1 : 10 },
    });
    expect(r.status()).toBe(201);
  }
}

const numbered = (count: number, needAt: (n: number) => boolean = () => false): Seed[] =>
  Array.from({ length: count }, (_, i) => ({ name: `품목${String(i + 1).padStart(2, '0')}`, need: needAt(i + 1) }));

async function openInventory(page: Page, storeId: string): Promise<void> {
  await page.goto(`/stores/${storeId}/inventory`);
}

const searchBox = (page: Page) => page.getByLabel('품목 이름으로 찾기');
const pageButton = (page: Page, n: number) => page.getByRole('button', { name: String(n), exact: true });
const editRow = (page: Page) =>
  page.getByRole('row').filter({ has: page.getByRole('button', { name: '저장', exact: true }) });
// 표 본문 줄 (머리 줄 제외)
const bodyRows = (page: Page) => page.getByRole('row').filter({ hasNot: page.getByRole('columnheader') });

test.describe.configure({ mode: 'serial' });

test.describe('재고 필터·검색·페이지 (05-3)', () => {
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

  test('10: 품목 10개 → 필터·검색·페이지 없음. 11개 → "전체 11"·"구매 필요 N"·검색·페이지 "1"·"2"', async ({ page }) => {
    await seed(page, storeId, numbered(10, (n) => n <= 2));
    await openInventory(page, storeId);
    await expect(page.getByText('전체 10개', { exact: true })).toBeVisible();
    await expect(searchBox(page)).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^전체 \d+$/ })).toHaveCount(0);
    await expect(pageButton(page, 1)).toHaveCount(0);
    await expect(pageButton(page, 2)).toHaveCount(0);

    await seed(page, storeId, [{ name: '품목11', need: true }]);
    await page.reload();

    await expect(page.getByRole('button', { name: '전체 11', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: '구매 필요 3', exact: true })).toBeVisible();
    await expect(searchBox(page)).toBeVisible();
    await expect(searchBox(page)).toHaveAttribute('placeholder', '품목 이름으로 찾기');
    await expect(pageButton(page, 1)).toBeVisible();
    await expect(pageButton(page, 2)).toBeVisible();
    await expect(pageButton(page, 3)).toHaveCount(0);
    await expect(bodyRows(page)).toHaveCount(10);
  });

  test('11: "2" → 11번째 품목만, "2" 에 aria-current="page"', async ({ page }) => {
    await seed(page, storeId, numbered(11));
    await openInventory(page, storeId);
    await expect(pageButton(page, 1)).toHaveAttribute('aria-current', 'page');

    await pageButton(page, 2).click();

    await expect(pageButton(page, 2)).toHaveAttribute('aria-current', 'page');
    await expect(pageButton(page, 1)).not.toHaveAttribute('aria-current', 'page');
    await expect(bodyRows(page)).toHaveCount(1);
    await expect(page.getByRole('row').filter({ hasText: '품목11' })).toHaveCount(1);
    await expect(page.getByRole('row').filter({ hasText: '품목01' })).toHaveCount(0);
  });

  test('12: "구매 필요" → 구매 필요 품목만, aria-pressed, 1페이지로', async ({ page }) => {
    await seed(page, storeId, numbered(11, (n) => [3, 5, 11].includes(n)));
    await openInventory(page, storeId);
    const all = page.getByRole('button', { name: '전체 11', exact: true });
    const need = page.getByRole('button', { name: '구매 필요 3', exact: true });
    await expect(all).toHaveAttribute('aria-pressed', 'true');
    await expect(need).toHaveAttribute('aria-pressed', 'false');
    await pageButton(page, 2).click();
    await expect(pageButton(page, 2)).toHaveAttribute('aria-current', 'page');

    await need.click();

    await expect(need).toHaveAttribute('aria-pressed', 'true');
    await expect(all).toHaveAttribute('aria-pressed', 'false');
    await expect(bodyRows(page)).toHaveCount(3);
    for (const n of ['품목03', '품목05', '품목11']) {
      await expect(page.getByRole('row').filter({ hasText: n })).toHaveCount(1);
    }
    // 개수는 매장 전체 기준 그대로, 검색·필터가 걸려 있어 결과가 적어도 계속 표시
    await expect(all).toBeVisible();
    await expect(searchBox(page)).toBeVisible();
  });

  test('13: 검색 "파" → 맞는 품목만, 1페이지로. 결과 없는 검색어 → "조건에 맞는 품목이 없어요."', async ({ page }) => {
    await seed(page, storeId, [...numbered(9), { name: '대파', need: false }, { name: '쪽파', need: false }]);
    await openInventory(page, storeId);
    await pageButton(page, 2).click();
    await expect(pageButton(page, 2)).toHaveAttribute('aria-current', 'page');

    await searchBox(page).fill('파');

    await expect(bodyRows(page)).toHaveCount(2);
    await expect(page.getByRole('row').filter({ hasText: '대파' })).toHaveCount(1);
    await expect(page.getByRole('row').filter({ hasText: '쪽파' })).toHaveCount(1);
    // 필터 개수는 검색과 무관하게 매장 전체 기준
    await expect(page.getByRole('button', { name: '전체 11', exact: true })).toBeVisible();

    await searchBox(page).fill('없는이름');

    await expect(page.getByText(EMPTY_RESULT, { exact: true })).toBeVisible();
    await expect(page.getByRole('columnheader', { name: '기준 재고', exact: true })).toBeVisible();
    await expect(searchBox(page)).toBeVisible();
  });

  test('14: 수정 줄이 열려 있으면 필터·검색·페이지 disabled', async ({ page }) => {
    await seed(page, storeId, numbered(11, (n) => n === 1));
    await openInventory(page, storeId);
    await expect(page.getByRole('button', { name: '전체 11', exact: true })).toBeEnabled();

    await page.getByRole('row').filter({ hasText: '품목01' }).getByRole('button', { name: '수정', exact: true }).click();

    await expect(page.getByRole('button', { name: '전체 11', exact: true })).toBeDisabled();
    await expect(page.getByRole('button', { name: '구매 필요 1', exact: true })).toBeDisabled();
    await expect(searchBox(page)).toBeDisabled();
    await expect(pageButton(page, 1)).toBeDisabled();
    await expect(pageButton(page, 2)).toBeDisabled();

    await editRow(page).getByRole('button', { name: '취소', exact: true }).click();
    await expect(searchBox(page)).toBeEnabled();
    await expect(pageButton(page, 2)).toBeEnabled();
  });

  test('15: 2페이지에서 품목 추가 저장 → 필터 전체·검색 비움·마지막 페이지에 새 품목', async ({ page }) => {
    await seed(page, storeId, numbered(15, () => true));
    await openInventory(page, storeId);
    const need = page.getByRole('button', { name: '구매 필요 15', exact: true });
    await need.click();
    await expect(need).toHaveAttribute('aria-pressed', 'true');
    await pageButton(page, 2).click();
    await expect(pageButton(page, 2)).toHaveAttribute('aria-current', 'page');

    await page.getByRole('button', { name: '품목 추가', exact: true }).click();
    const row = editRow(page);
    await row.getByPlaceholder('품목 이름').fill('새품목');
    await row.getByLabel('기준 재고', { exact: true }).fill('10');
    await row.getByLabel('남은 수량', { exact: true }).fill('10');
    await row.getByRole('button', { name: '저장', exact: true }).click();

    await expect(editRow(page)).toHaveCount(0);
    await expect(page.getByRole('button', { name: '전체 16', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(searchBox(page)).toHaveValue('');
    await expect(pageButton(page, 2)).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('row').filter({ hasText: '새품목' })).toHaveCount(1);
  });

  test('16: 수정 줄·새 줄이 열려도 표 머리 칸의 x 위치 그대로 (1px 이내)', async ({ page }) => {
    await seed(page, storeId, numbered(3));
    await openInventory(page, storeId);
    const heads = page.getByRole('columnheader');
    await expect(heads).toHaveCount(6);
    const xs = async () => {
      const out: number[] = [];
      for (let i = 0; i < 6; i++) out.push((await heads.nth(i).boundingBox())!.x);
      return out;
    };
    const before = await xs();

    await page.getByRole('row').filter({ hasText: '품목01' }).getByRole('button', { name: '수정', exact: true }).click();
    await expect(editRow(page)).toHaveCount(1);
    const editing = await xs();
    before.forEach((x, i) => expect(Math.abs(editing[i] - x)).toBeLessThanOrEqual(1));

    await editRow(page).getByRole('button', { name: '취소', exact: true }).click();
    await page.getByRole('button', { name: '품목 추가', exact: true }).click();
    await expect(editRow(page)).toHaveCount(1);
    const adding = await xs();
    before.forEach((x, i) => expect(Math.abs(adding[i] - x)).toBeLessThanOrEqual(1));
  });

  test('17: 복사 실패(writeText 거부) → "복사하지 못했어요." 만 보이고 "복사했어요" 없음, role="status"', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: () => Promise.reject(new Error('denied')) },
      });
    });
    await seed(page, storeId, numbered(2, () => true));
    await openInventory(page, storeId);
    await page.getByRole('button', { name: '전체 보기' }).click();
    const dialog = page.getByRole('dialog');

    await dialog.getByRole('button', { name: '복사', exact: true }).click();

    await expect(dialog.getByRole('status')).toHaveText('복사하지 못했어요.');
    await expect(dialog.getByText('복사했어요')).toHaveCount(0);
    await expect(dialog.getByRole('button', { name: '복사', exact: true })).toBeVisible();
  });

  test('18: 캡처 INV-02 (15개, 구매 필요 12개, 1페이지)', async ({ page }) => {
    await seed(page, storeId, numbered(15, (n) => n <= 12));
    await openInventory(page, storeId);

    await expect(page.getByRole('button', { name: '구매 필요 12', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: '전체 15', exact: true })).toBeVisible();
    await expect(pageButton(page, 1)).toHaveAttribute('aria-current', 'page');
    await page.screenshot({ path: `${SHOT_DIR}/inventory-many.png`, fullPage: true });
  });
});
