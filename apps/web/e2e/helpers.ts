import { expect, type Page } from '@playwright/test';

// 테스트 사장님으로 로그인. web 프록시 경유라 sid 쿠키가 브라우저 컨텍스트에 저장됨
export async function loginAsTestOwner(page: Page): Promise<void> {
  const res = await page.request.post('/api/auth/test-login');
  expect(res.status()).toBe(200);
}
