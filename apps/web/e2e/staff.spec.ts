import { expect, test, type Page } from '@playwright/test';
import { loginAsTestOwner } from './helpers';

const SHOT_DIR = 'test-results/screens';

// 테스트 사장님의 매장 전부 삭제 후 매장 하나 생성, 스케줄표 메뉴까지 이동
async function resetAndOpenSchedule(page: Page): Promise<string> {
  const list = await page.request.get('/api/stores');
  expect(list.status()).toBe(200);
  const stores: { id: string }[] = await list.json();
  for (const s of stores) {
    const del = await page.request.delete(`/api/stores/${s.id}`);
    expect(del.status()).toBe(204);
  }
  const created = await page.request.post('/api/stores', { data: { name: '직원 테스트 매장' } });
  expect(created.status()).toBe(201);
  const store: { id: string } = await created.json();

  await page.goto(`/stores/${store.id}`);
  await page.getByRole('link', { name: '스케줄표', exact: true }).click();
  return store.id;
}

async function addStaff(page: Page, name: string, wage: string): Promise<void> {
  await page.getByRole('button', { name: '직원 추가' }).click();
  const dialog = page.getByRole('dialog', { name: '직원 추가' });
  await dialog.getByLabel('직원 이름').fill(name);
  await dialog.getByLabel('시급 (원)').fill(wage);
  await dialog.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

// "직원별 주간 근무 · 시급" 카드 (정시 스케줄표 카드에도 직원 이름이 있어 범위 한정)
function staffCard(page: Page) {
  return page.locator('section').filter({ has: page.getByRole('heading', { name: '직원별 주간 근무 · 시급' }) });
}

test.describe.configure({ mode: 'serial' });

test.describe('직원 추가·수정·삭제 화면 (03-1)', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsTestOwner(page);
    await resetAndOpenSchedule(page);
    // 메뉴 "스케줄표" 는 대시보드, 직원 화면은 "정시 스케줄표" 탭 (대시보드에 링크 2개, 탭이 앞)
    await page.getByRole('link', { name: '정시 스케줄표', exact: true }).first().click();
    await expect(page).toHaveURL(/\/stores\/[0-9a-f-]+\/schedule\/weekly$/);
  });

  test.afterEach(async ({ page }) => {
    const list = await page.request.get('/api/stores');
    const stores: { id: string }[] = await list.json();
    for (const s of stores) await page.request.delete(`/api/stores/${s.id}`);
  });

  test('9: 메뉴 "스케줄표" → /schedule(대시보드), 제목 "스케줄표", 탭 3개, "정시 스케줄표" 탭 → "정시 스케줄표" 강조', async ({ page }) => {
    await page.getByRole('link', { name: '스케줄표', exact: true }).click();
    await expect(page).toHaveURL(/\/stores\/[0-9a-f-]+\/schedule$/);
    await expect(page.getByRole('link', { name: '대시보드', exact: true })).toHaveClass(/text-primary/);
    await page.getByRole('link', { name: '정시 스케줄표', exact: true }).first().click();
    await expect(page).toHaveURL(/\/stores\/[0-9a-f-]+\/schedule\/weekly$/);
    await expect(page.getByRole('heading', { name: '스케줄표', exact: true })).toBeVisible();
    for (const label of ['대시보드', '정시 스케줄표', '특이사항']) {
      await expect(page.getByRole('link', { name: label, exact: true }).first()).toBeVisible();
    }
    await expect(page.getByRole('link', { name: '정시 스케줄표', exact: true }).first()).toHaveClass(/text-primary/);
    await expect(page.getByRole('link', { name: '특이사항', exact: true })).not.toHaveClass(/text-primary/);
  });

  test('10: "직원 추가" → 모달, 비면 저장 잠금, 시급 "10,500" 표시, 저장 → 목록에 "김민지"·"시급 10,500원"', async ({
    page,
  }) => {
    // 직원 0명이면 빈 상태 카드, 버튼 "첫 직원 추가하기" (이름에 "직원 추가" 포함)
    await expect(page.getByText('등록된 근무표가 없습니다')).toBeVisible();
    await page.getByRole('button', { name: '직원 추가' }).click();

    const dialog = page.getByRole('dialog', { name: '직원 추가' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('button', { name: '닫기' })).toBeVisible();
    await expect(dialog.getByRole('button', { name: '취소' })).toBeVisible();
    const save = dialog.getByRole('button', { name: '저장', exact: true });
    await expect(save).toBeDisabled();
    await page.screenshot({ path: `${SHOT_DIR}/staff-add-modal.png`, fullPage: true });

    await dialog.getByLabel('직원 이름').fill('김민지');
    await expect(save).toBeDisabled();
    await dialog.getByLabel('시급 (원)').fill('10500');
    await expect(dialog.getByLabel('시급 (원)')).toHaveValue('10,500');
    await expect(save).toBeEnabled();
    await save.click();

    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByText('직원별 주간 근무 · 시급')).toBeVisible();
    await expect(staffCard(page).getByText('김민지', { exact: true })).toBeVisible();
    await expect(staffCard(page).getByText('시급 10,500원')).toBeVisible();
    await page.screenshot({ path: `${SHOT_DIR}/staff-list.png`, fullPage: true });
  });

  test('11: "수정" → 지금 값 채워진 모달 → 시급 11000 저장 → "시급 11,000원"', async ({ page }) => {
    await addStaff(page, '김민지', '10500');

    await page.getByRole('button', { name: '수정', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: '직원 수정' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel('직원 이름')).toHaveValue('김민지');
    await expect(dialog.getByLabel('시급 (원)')).toHaveValue('10,500');
    await expect(dialog.getByRole('button', { name: '삭제', exact: true })).toBeVisible();
    await page.screenshot({ path: `${SHOT_DIR}/staff-edit-modal.png`, fullPage: true });

    await dialog.getByLabel('시급 (원)').fill('11000');
    await dialog.getByRole('button', { name: '저장', exact: true }).click();

    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(staffCard(page).getByText('시급 11,000원')).toBeVisible();
    await expect(staffCard(page).getByText('시급 10,500원')).toHaveCount(0);
  });

  test('12: "수정" → "삭제" → 확인창 없이 닫히고 목록에서 사라짐', async ({ page }) => {
    await addStaff(page, '김민지', '10500');

    await page.getByRole('button', { name: '수정', exact: true }).click();
    await page.getByRole('dialog', { name: '직원 수정' }).getByRole('button', { name: '삭제', exact: true }).click();

    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(staffCard(page).getByText('김민지', { exact: true })).toHaveCount(0);
  });

  test('13: 수정 모달 저장 409 → 안내 문구 → 같은 모달에서 다시 저장 → 최신 version 으로 성공', async ({ page }) => {
    await addStaff(page, '김민지', '10500');
    const storeId = page.url().match(/\/stores\/([0-9a-f-]+)\//)![1];

    await page.getByRole('button', { name: '수정', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: '직원 수정' });
    await expect(dialog).toBeVisible();

    // 모달이 열려 있는 사이 다른 곳에서 먼저 수정 (version 1 → 2)
    const list = await page.request.get(`/api/stores/${storeId}/staff`);
    const staff: { id: string; version: number }[] = await list.json();
    const patched = await page.request.patch(`/api/stores/${storeId}/staff/${staff[0].id}`, {
      data: { name: '김민지', hourlyWage: 10800, version: staff[0].version },
    });
    expect(patched.status()).toBe(200);

    await dialog.getByLabel('시급 (원)').fill('11000');
    await dialog.getByRole('button', { name: '저장', exact: true }).click();
    await expect(dialog.getByText('다른 곳에서 먼저 바뀌었어요. 최신 내용으로 다시 불러왔어요.')).toBeVisible();

    await dialog.getByRole('button', { name: '저장', exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(staffCard(page).getByText('시급 11,000원')).toBeVisible();
  });
});
