import { expect, test } from '@playwright/test';

test.describe('테스트 계정 로그인 (02-2)', () => {
  test('5: 개발 서버 /login 에 "테스트 계정으로 계속하기" 버튼 표시', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByRole('button', { name: '테스트 계정으로 계속하기' })).toBeVisible();
  });

  test('6: 버튼 클릭 → /stores, 로그아웃 → /logout, 이후 /stores 접근 → /login', async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('button', { name: '테스트 계정으로 계속하기' }).click();
    await expect(page).toHaveURL(/\/stores$/);

    await page.getByText('로그아웃', { exact: true }).click();
    await expect(page).toHaveURL(/\/logout$/);

    await page.goto('/stores');
    await expect(page).toHaveURL(/\/login$/);
  });
});
