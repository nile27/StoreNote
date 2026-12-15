import { expect, test, type Page } from '@playwright/test';
import { loginAsTestOwner } from './helpers';

const SHOT_DIR = 'test-results/screens';

// 테스트 사장님의 매장 전부 삭제 (api 직접 호출)
async function clearStores(page: Page): Promise<void> {
  const list = await page.request.get('/api/stores');
  expect(list.status()).toBe(200);
  const stores: { id: string }[] = await list.json();
  for (const s of stores) {
    const del = await page.request.delete(`/api/stores/${s.id}`);
    expect(del.status()).toBe(204);
  }
}

// 모달로 매장 추가
async function addStore(page: Page, name: string, category?: string): Promise<void> {
  await page.getByPlaceholder('예: 하루국밥 연남점').fill(name);
  if (category) await page.getByPlaceholder('예: 카페').fill(category);
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

test.describe.configure({ mode: 'serial' });

test.describe('매장 목록·추가·수정·삭제 화면 (02-3)', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsTestOwner(page);
    await clearStores(page);
  });

  test.afterEach(async ({ page }) => {
    await clearStores(page);
  });

  test('10: 매장 0개 → 빈 상태 표시, "+ 매장 추가" 없음, "첫 매장 만들기" → 매장 추가 모달', async ({ page }) => {
    await page.goto('/stores');

    await expect(page.getByText('아직 매장이 없어요')).toBeVisible();
    await expect(page.getByText('첫 매장을 만들면 근무표, 재고, 손익을 관리할 수 있어요.')).toBeVisible();
    await expect(page.getByRole('button', { name: '+ 매장 추가' })).toHaveCount(0);
    await page.screenshot({ path: `${SHOT_DIR}/stores-empty.png`, fullPage: true });

    await page.getByRole('button', { name: '첫 매장 만들기' }).click();

    const dialog = page.getByRole('dialog', { name: '매장 추가' });
    await expect(dialog).toBeVisible();
    await page.screenshot({ path: `${SHOT_DIR}/stores-add-modal.png`, fullPage: true });
  });

  test('11: 이름 비면 저장 잠금, 입력 후 저장 → 카드 생김(이름, 업종, 오늘 근무 0명, 구매 필요 0개)', async ({
    page,
  }) => {
    await page.goto('/stores');
    await page.getByRole('button', { name: '첫 매장 만들기' }).click();

    const dialog = page.getByRole('dialog', { name: '매장 추가' });
    await expect(dialog.getByText('매장 이름', { exact: true })).toBeVisible();
    await expect(dialog.getByText('업종 (선택)')).toBeVisible();
    await expect(dialog.getByRole('button', { name: '취소' })).toBeVisible();
    await expect(dialog.getByRole('button', { name: '닫기' })).toBeVisible();
    const save = dialog.getByRole('button', { name: '저장', exact: true });
    await expect(save).toBeDisabled();

    await dialog.getByPlaceholder('예: 하루국밥 연남점').fill('하루국밥 연남점');
    await dialog.getByPlaceholder('예: 카페').fill('음식점');
    await expect(save).toBeEnabled();
    await save.click();

    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByText('하루국밥 연남점')).toBeVisible();
    await expect(page.getByText('음식점', { exact: true })).toBeVisible();
    await expect(page.getByText('오늘 근무 0명')).toBeVisible();
    await expect(page.getByText('구매 필요 0개')).toBeVisible();
    // 0개는 회색 (빨간색은 1개 이상일 때만)
    await expect(page.getByText('0개', { exact: true })).not.toHaveClass(/text-danger/);
    await expect(page.getByRole('button', { name: '+ 매장 추가' })).toBeVisible();
    await page.screenshot({ path: `${SHOT_DIR}/stores-list.png`, fullPage: true });
  });

  test('12: 점3개 → 이름 바꾸기 → 지금 값 채워진 모달 → 저장 → 카드 이름 변경', async ({ page }) => {
    await page.goto('/stores');
    await page.getByRole('button', { name: '첫 매장 만들기' }).click();
    await addStore(page, '이전 이름', '카페');

    await page.getByRole('button', { name: '매장 메뉴' }).click();
    await page.getByText('이름 바꾸기', { exact: true }).click();

    const dialog = page.getByRole('dialog', { name: '매장 이름 바꾸기' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByPlaceholder('예: 하루국밥 연남점')).toHaveValue('이전 이름');
    await expect(dialog.getByPlaceholder('예: 카페')).toHaveValue('카페');

    await dialog.getByPlaceholder('예: 하루국밥 연남점').fill('새 이름');
    await dialog.getByRole('button', { name: '저장', exact: true }).click();

    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByText('새 이름')).toBeVisible();
    await expect(page.getByText('이전 이름')).toHaveCount(0);
  });

  test('13: 점3개 → 삭제 → 확인 모달 문구 → 삭제 → 카드 사라짐', async ({ page }) => {
    await page.goto('/stores');
    await page.getByRole('button', { name: '첫 매장 만들기' }).click();
    await addStore(page, '지울 매장');

    await page.getByRole('button', { name: '매장 메뉴' }).click();
    await page.getByText('삭제', { exact: true }).click();

    const dialog = page.getByRole('dialog', { name: '매장 삭제' });
    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByText('지울 매장의 근무표, 재고, 손익, 일정 기록이 모두 지워져요. 되돌릴 수 없어요.'),
    ).toBeVisible();
    await expect(dialog.getByRole('button', { name: '취소' })).toBeVisible();
    await page.screenshot({ path: `${SHOT_DIR}/stores-delete-modal.png`, fullPage: true });

    await dialog.getByRole('button', { name: '삭제', exact: true }).click();

    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByText('지울 매장')).toHaveCount(0);
    await expect(page.getByText('아직 매장이 없어요')).toBeVisible();
  });

  test('14: 카드 클릭 → /stores/:id, 상단 메뉴에 매장 이름·메뉴 5개, 홈 강조, 매장 이름 버튼 → /stores', async ({
    page,
  }) => {
    await page.goto('/stores');
    await page.getByRole('button', { name: '첫 매장 만들기' }).click();
    await addStore(page, '메뉴 매장');

    await page.getByText('메뉴 매장').click();
    await expect(page).toHaveURL(/\/stores\/[0-9a-f-]+$/);

    const switcher = page.getByRole('button', { name: '매장 바꾸기' });
    await expect(switcher).toContainText('메뉴 매장');
    for (const label of ['홈', '스케줄표', '재고', '손익', '일정']) {
      await expect(page.getByRole('link', { name: label, exact: true })).toBeVisible();
    }
    await expect(page.getByRole('link', { name: '홈', exact: true })).toHaveClass(/bg-primary-soft/);
    await expect(page.getByRole('link', { name: '홈', exact: true })).toHaveClass(/text-primary/);
    await page.screenshot({ path: `${SHOT_DIR}/store-top-nav.png`, fullPage: true });

    await switcher.click();
    await expect(page).toHaveURL(/\/stores$/);
  });
});
