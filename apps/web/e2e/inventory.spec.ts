import { expect, test, type Page } from '@playwright/test';
import { loginAsTestOwner } from './helpers';

// 재고 품목 표·줄 안 추가·수정·삭제 화면 (명세 05-1 기준 12~18, INV-01, INV-03, INV-04, MOD-INV-03)
const SHOT_DIR = 'test-results/screens';
const DUP_MESSAGE = '같은 이름의 품목이 있어요.';

// 테스트 사장님의 매장 전부 삭제 → 매장 하나 생성
async function resetStore(page: Page): Promise<string> {
  const list = await page.request.get('/api/stores');
  expect(list.status()).toBe(200);
  const stores: { id: string }[] = await list.json();
  for (const s of stores) {
    const del = await page.request.delete(`/api/stores/${s.id}`);
    expect(del.status()).toBe(204);
  }
  const created = await page.request.post('/api/stores', { data: { name: '재고 테스트 매장' } });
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

async function openInventory(page: Page, storeId: string): Promise<void> {
  await page.goto(`/stores/${storeId}`);
  await page.getByRole('link', { name: '재고', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/stores/${storeId}/inventory$`));
}

// 보기 줄: 이름으로 찾기. 수정 줄은 입력 값이라 hasText 로 못 찾으므로 "저장" 버튼으로 찾음
const viewRow = (page: Page, name: string) => page.getByRole('row').filter({ hasText: name });
const editRow = (page: Page) =>
  page.getByRole('row').filter({ has: page.getByRole('button', { name: '저장', exact: true }) });

test.describe.configure({ mode: 'serial' });

test.describe('재고 품목 화면 (05-1)', () => {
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

  test('12: 품목 0개 → 빈 상태 문구, "첫 품목 추가하기" → 표와 새 줄', async ({ page }) => {
    await openInventory(page, storeId);

    await expect(page.getByRole('heading', { name: '재고', exact: true })).toBeVisible();
    await expect(page.getByText('등록된 재고 품목이 없어요', { exact: true })).toBeVisible();
    await expect(page.getByText('자주 발주하는 품목의 이름, 단위, 기준 재고를 등록해 두세요.', { exact: true })).toBeVisible();
    await page.screenshot({ path: `${SHOT_DIR}/inventory-empty.png`, fullPage: true });

    await page.getByRole('button', { name: '첫 품목 추가하기' }).click();

    await expect(page.getByPlaceholder('품목 이름')).toBeVisible();
    await expect(page.getByText('등록된 재고 품목이 없어요')).toHaveCount(0);
    for (const head of ['기준 재고', '남은 수량', '상태', '이번 달 사용량', '관리']) {
      await expect(page.getByRole('columnheader', { name: head, exact: true })).toBeVisible();
    }
  });

  test('13: "품목 추가" 새 줄 → 이름 비면 저장 잠금·빨간 테두리, 입력 후 저장 → "(단)"·"충분"·"전체 1개"', async ({ page }) => {
    await openInventory(page, storeId);
    await page.getByRole('button', { name: '첫 품목 추가하기' }).click();

    const row = editRow(page);
    const save = row.getByRole('button', { name: '저장', exact: true });
    await expect(row.getByRole('button', { name: '취소', exact: true })).toBeVisible();
    await expect(row.getByRole('button', { name: '삭제', exact: true })).toHaveCount(0);
    await expect(row.getByPlaceholder('단위')).toBeVisible();
    await expect(row.getByText('-', { exact: true })).toHaveCount(2); // 상태·사용량
    await expect(save).toBeDisabled();
    await expect(row.getByPlaceholder('품목 이름')).toHaveAttribute('aria-invalid', 'true');
    await page.screenshot({ path: `${SHOT_DIR}/inventory-add-row.png`, fullPage: true });

    await row.getByPlaceholder('품목 이름').fill('대파');
    await row.getByPlaceholder('단위').fill('단');
    await row.getByLabel('기준 재고', { exact: true }).fill('10');
    await row.getByLabel('남은 수량', { exact: true }).fill('12');
    await expect(row.getByPlaceholder('품목 이름')).not.toHaveAttribute('aria-invalid', 'true');
    await expect(save).toBeEnabled();
    await save.click();

    await expect(editRow(page)).toHaveCount(0);
    const saved = viewRow(page, '대파');
    await expect(saved.getByText('(단)', { exact: true })).toBeVisible();
    await expect(saved.getByText('충분', { exact: true })).toBeVisible();
    await expect(saved.getByText('0단', { exact: true })).toBeVisible();
    await expect(page.getByText('전체 1개', { exact: true })).toBeVisible();
    await expect(page.getByText('품목별 남은 수량', { exact: true })).toBeVisible();
  });

  test('14: 새 줄·수정 줄이 열려 있으면 다른 "수정"·"품목 추가" disabled, 닫으면 풀림', async ({ page }) => {
    await apiAddItem(page, storeId, { name: '대파', baseQty: 10, currentQty: 12 });
    await apiAddItem(page, storeId, { name: '양파', baseQty: 10, currentQty: 12 });
    await openInventory(page, storeId);
    await expect(page.getByText('전체 2개', { exact: true })).toBeVisible();
    const add = page.getByRole('button', { name: '품목 추가', exact: true });
    const edits = page.getByRole('button', { name: '수정', exact: true });

    // 새 줄
    await add.click();
    await expect(edits).toHaveCount(2);
    await expect(edits.first()).toBeDisabled();
    await expect(edits.last()).toBeDisabled();
    await expect(add).toBeDisabled();
    await editRow(page).getByRole('button', { name: '취소', exact: true }).click();
    await expect(edits.first()).toBeEnabled();
    await expect(edits.last()).toBeEnabled();
    await expect(add).toBeEnabled();

    // 수정 줄: 열린 줄의 수정 버튼은 없고 다른 줄 수정과 "품목 추가" 잠금
    await edits.first().click();
    await expect(edits).toHaveCount(1);
    await expect(edits.first()).toBeDisabled();
    await expect(add).toBeDisabled();
    await editRow(page).getByRole('button', { name: '취소', exact: true }).click();
    await expect(edits).toHaveCount(2);
    await expect(edits.first()).toBeEnabled();
    await expect(add).toBeEnabled();
  });

  test('15: "수정" → "−" 세 번 → 저장 → 남은 수량 9, 사용량 "3단", 상태 "구매 필요 · 1단"', async ({ page }) => {
    await apiAddItem(page, storeId, { name: '대파', unit: '단', baseQty: 10, currentQty: 12 });
    await openInventory(page, storeId);
    await expect(viewRow(page, '대파').getByText('충분', { exact: true })).toBeVisible();
    await expect(viewRow(page, '대파').getByText('0단', { exact: true })).toBeVisible();

    await viewRow(page, '대파').getByRole('button', { name: '수정', exact: true }).click();
    const row = editRow(page);
    await expect(row.getByPlaceholder('품목 이름')).toHaveValue('대파');
    await expect(row.getByLabel('남은 수량', { exact: true })).toHaveValue('12');
    await page.screenshot({ path: `${SHOT_DIR}/inventory-edit-row.png`, fullPage: true });

    const minus = row.getByRole('button', { name: '남은 수량 줄이기' });
    await minus.click();
    await minus.click();
    await minus.click();
    await expect(row.getByLabel('남은 수량', { exact: true })).toHaveValue('9');
    await row.getByRole('button', { name: '저장', exact: true }).click();

    await expect(editRow(page)).toHaveCount(0);
    const saved = viewRow(page, '대파');
    await expect(saved.getByText('9', { exact: true })).toBeVisible();
    await expect(saved.getByText('3단', { exact: true })).toBeVisible();
    await expect(saved.getByText('구매 필요 · 1단')).toBeVisible();
    await expect(saved.getByText('충분', { exact: true })).toHaveCount(0);
  });

  test('15-1: 남은 수량 0 이면 "−" 잠금', async ({ page }) => {
    await apiAddItem(page, storeId, { name: '대파', baseQty: 10, currentQty: 1 });
    await openInventory(page, storeId);

    await viewRow(page, '대파').getByRole('button', { name: '수정', exact: true }).click();
    const row = editRow(page);
    const minus = row.getByRole('button', { name: '남은 수량 줄이기' });
    await expect(minus).toBeEnabled();
    await minus.click();
    await expect(row.getByLabel('남은 수량', { exact: true })).toHaveValue('0');
    await expect(minus).toBeDisabled();
  });

  test('16: 같은 이름으로 저장 → 줄 아래 409 문구, 줄은 열린 채', async ({ page }) => {
    await apiAddItem(page, storeId, { name: '대파', baseQty: 10, currentQty: 12 });
    await apiAddItem(page, storeId, { name: '양파', baseQty: 10, currentQty: 12 });
    await openInventory(page, storeId);

    await viewRow(page, '양파').getByRole('button', { name: '수정', exact: true }).click();
    await editRow(page).getByPlaceholder('품목 이름').fill('대파');
    await editRow(page).getByRole('button', { name: '저장', exact: true }).click();

    await expect(page.getByRole('alert').getByText(DUP_MESSAGE, { exact: true })).toBeVisible();
    await expect(editRow(page)).toHaveCount(1);
  });

  test('17: 수정 줄 "삭제" → 모달 "대파를 삭제할까요?"·문구, "취소"는 그대로, "삭제" → 줄 사라짐', async ({ page }) => {
    await apiAddItem(page, storeId, { name: '대파', baseQty: 10, currentQty: 12 });
    await apiAddItem(page, storeId, { name: '양파', baseQty: 10, currentQty: 12 });
    await openInventory(page, storeId);

    await viewRow(page, '대파').getByRole('button', { name: '수정', exact: true }).click();
    await editRow(page).getByRole('button', { name: '삭제', exact: true }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText('대파를 삭제할까요?', { exact: true })).toBeVisible();
    await expect(dialog.getByText('재고 목록에서 빠져요. 지난 수량 기록은 남아요.', { exact: true })).toBeVisible();
    await page.screenshot({ path: `${SHOT_DIR}/inventory-delete-modal.png`, fullPage: true });

    await dialog.getByRole('button', { name: '취소', exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByText('전체 2개', { exact: true })).toBeVisible();

    await editRow(page).getByRole('button', { name: '삭제', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: '삭제', exact: true }).click();

    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(viewRow(page, '대파')).toHaveCount(0);
    await expect(viewRow(page, '양파')).toHaveCount(1);
    await expect(page.getByText('전체 1개', { exact: true })).toBeVisible();
  });

  // 다른 기기에서 삭제 흉내: 수정 줄이 열린 채 API 로 직접 삭제 → 저장 시 404 → 목록 다시 불러옴
  async function deleteBehindScreen(page: Page, name: string): Promise<void> {
    const res = await page.request.get(`/api/stores/${storeId}/items`);
    const rows: { id: string; name: string }[] = ((await res.json()) as { items: { id: string; name: string }[] }).items;
    const target = rows.find((r) => r.name === name)!;
    const del = await page.request.delete(`/api/stores/${storeId}/items/${target.id}`);
    expect(del.status()).toBe(204);
  }

  test('19: 수정 중인 품목이 다른 곳에서 삭제됨 → 저장(404) 후 줄 사라지고 다른 "수정"·"품목 추가" 풀림', async ({ page }) => {
    await apiAddItem(page, storeId, { name: '대파', baseQty: 10, currentQty: 12 });
    await apiAddItem(page, storeId, { name: '양파', baseQty: 10, currentQty: 12 });
    await openInventory(page, storeId);

    await viewRow(page, '대파').getByRole('button', { name: '수정', exact: true }).click();
    await deleteBehindScreen(page, '대파');
    await editRow(page).getByRole('button', { name: '저장', exact: true }).click();

    await expect(page.getByText('전체 1개', { exact: true })).toBeVisible();
    await expect(viewRow(page, '대파')).toHaveCount(0);
    await expect(viewRow(page, '양파').getByRole('button', { name: '수정', exact: true })).toBeEnabled();
    await expect(page.getByRole('button', { name: '품목 추가', exact: true })).toBeEnabled();
  });

  test('20: 품목 1개를 수정 중 다른 곳에서 삭제됨 → 저장 후 빈 상태 "첫 품목 추가하기"', async ({ page }) => {
    await apiAddItem(page, storeId, { name: '대파', baseQty: 10, currentQty: 12 });
    await openInventory(page, storeId);

    await viewRow(page, '대파').getByRole('button', { name: '수정', exact: true }).click();
    await deleteBehindScreen(page, '대파');
    await editRow(page).getByRole('button', { name: '저장', exact: true }).click();

    await expect(page.getByText('등록된 재고 품목이 없어요', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: '첫 품목 추가하기' })).toBeVisible();
  });
});
