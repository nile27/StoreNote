import { expect, test } from '@playwright/test';

const SHOT_DIR = 'test-results/screens';

test.describe('로그인·로그아웃 화면 (02-1)', () => {
  test('9: /login 에 제목·안내·Google 버튼·약관 문구 표시, 카카오 버튼·오류 알림 없음', async ({ page }) => {
    await page.goto('/login');

    await expect(page.getByRole('heading', { name: '로그인', exact: true })).toBeVisible();
    await expect(page.getByText('비밀번호 없이, 쓰던 계정으로 들어와요.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Google로 계속하기' })).toBeVisible();
    await expect(page.getByText('계속하면 이용약관과 개인정보처리방침에 동의하게 돼요.')).toBeVisible();
    await expect(page.getByText(/카카오/)).toHaveCount(0);
    await expect(page.getByText('로그인하지 못했어요')).toHaveCount(0);

    await page.screenshot({ path: `${SHOT_DIR}/login.png`, fullPage: true });
  });

  test('9-b: Google 버튼 클릭 시 api 302 의 Location 이 Google 인증 주소', async ({ page }) => {
    // 실제 Google 접속 차단. 서버 redirect 대상은 page.route 로 가로채지 못해
    // api 응답(302)을 직접 받아 Location 만 읽고 브라우저에는 200 빈 응답을 돌려줌
    let location: string | null | undefined;
    await page.route('**/api/auth/google', async (route) => {
      const res = await route.fetch({ maxRedirects: 0 });
      expect(res.status()).toBe(302);
      location = res.headers()['location'];
      await route.fulfill({ status: 200, contentType: 'text/html', body: '' });
    });
    // 안전장치: Google 로 직접 향하는 요청은 모두 차단
    await page.route('https://accounts.google.com/**', (route) => route.abort());

    await page.goto('/login');
    await page.getByRole('link', { name: 'Google로 계속하기' }).click();
    await expect.poll(() => location).toBeTruthy();

    const url = new URL(location!);
    expect(url.origin + url.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    const q = url.searchParams;
    expect(q.get('client_id')).toBe('test-client-id');
    expect(q.get('response_type')).toBe('code');
    expect(q.get('scope')).toBe('openid email profile');
    expect(q.get('state')).toBeTruthy();
  });

  test('10: /login?error=1 에 오류 알림 표시, Google 버튼 유지', async ({ page }) => {
    await page.goto('/login?error=1');

    await expect(page.getByText('로그인하지 못했어요')).toBeVisible();
    await expect(
      page.getByText('로그인을 취소했거나 연결이 끊겼어요. 아래 버튼으로 다시 시도해 주세요.'),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: 'Google로 계속하기' })).toBeVisible();

    await page.screenshot({ path: `${SHOT_DIR}/login-error.png`, fullPage: true });
  });

  test('11: 쿠키 없이 /stores 접근 시 /login 으로 이동', async ({ page }) => {
    await page.goto('/stores');
    await expect(page).toHaveURL(/\/login$/);
  });

  test('11-b: / 접근 시 /login 으로 이동', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveURL(/\/login$/);
  });

  test('12: 상단 메뉴 로그아웃 → 실제 POST /api/auth/logout 후 /logout 이동', async ({ page }) => {
    await page.route('**/api/me', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 'e2e-owner',
          name: '테스트 사장님',
          email: 'e2e@example.com',
          provider: 'GOOGLE',
        }),
      }),
    );

    await page.goto('/stores');
    await expect(page).toHaveURL(/\/stores$/);

    const logoutResponse = page.waitForResponse(
      (res) => res.url().includes('/api/auth/logout') && res.request().method() === 'POST',
    );
    await page.getByText('로그아웃', { exact: true }).click();
    const res = await logoutResponse;
    expect(res.status()).toBeGreaterThanOrEqual(200);
    expect(res.status()).toBeLessThan(300);
    await expect(page).toHaveURL(/\/logout$/);

    // /api/me 가로채기 해제 후 보호 화면 재접근
    await page.unroute('**/api/me');
    await page.goto('/stores');
    await expect(page).toHaveURL(/\/login$/);
  });

  test('13: /logout 화면 문구, 다시 로그인 → /login, 첫 화면으로 → / → /login', async ({ page }) => {
    await page.goto('/logout');

    await expect(page.getByText('로그아웃했어요')).toBeVisible();
    await expect(page.getByText('저장한 기록은 그대로 남아 있어요.')).toBeVisible();
    await page.screenshot({ path: `${SHOT_DIR}/logout.png`, fullPage: true });

    await page.getByText('다시 로그인', { exact: true }).click();
    await expect(page).toHaveURL(/\/login$/);

    await page.goto('/logout');
    await page.getByText('첫 화면으로', { exact: true }).click();
    await expect(page).toHaveURL(/\/login$/);
  });
});
