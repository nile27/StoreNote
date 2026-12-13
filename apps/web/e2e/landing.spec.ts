import { expect, test } from '@playwright/test';
import { loginAsTestOwner } from './helpers';

const SHOT_DIR = 'test-results/screens';
const TITLE = '단톡방과 수첩에 흩어진 가게 일, 한곳에서 정리해요';

// 링크·버튼 구현 방식에 상관없이 글자로 찾음 (exact)
const text = (page: import('@playwright/test').Page, value: string) =>
  page.getByText(value, { exact: true });

test.describe('랜딩 화면 (02-4, AUTH-01)', () => {
  test('1: / 접속 시 제목과 세 영역 제목 표시, /login 으로 이동하지 않음', async ({ page }) => {
    await page.goto('/');

    await expect(text(page, TITLE)).toBeVisible();
    await expect(text(page, '사장님이 매일 챙기는 네 가지')).toBeVisible();
    await expect(text(page, '이렇게 시작해요')).toBeVisible();
    await expect(text(page, '구글이나 카카오 계정으로 바로 시작해요')).toBeVisible();
    await expect(page).toHaveURL(/\/$/);
  });

  test('2: 기능 카드 4개 제목과 시작 단계 1·2·3 문구 표시', async ({ page }) => {
    await page.goto('/');

    for (const title of ['스케줄표', '재고', '손익', '일정']) {
      await expect(text(page, title)).toBeVisible();
    }
    await expect(page.getByText('구글이나 카카오로 로그인하고 매장을 만들어요')).toBeVisible();
    await expect(page.getByText('직원과 근무표, 재고 품목, 고정비를 한 번 등록해요')).toBeVisible();
    await expect(
      page.getByText('매일 매출과 남은 재고만 적으면 순수익과 구매 목록이 나와요', { exact: true }),
    ).toBeVisible();
  });

  test('3: 미리보기 예시 값 6,129,750원, 2건, 14kg 구매 필요 표시', async ({ page }) => {
    await page.goto('/');

    await expect(text(page, '6,129,750원')).toBeVisible();
    await expect(text(page, '2건')).toBeVisible();
    await expect(text(page, '14kg 구매 필요')).toBeVisible();
  });

  test('4-a: 상단 "로그인" → /login', async ({ page }) => {
    await page.goto('/');
    await expect(text(page, TITLE)).toBeVisible();
    await text(page, '로그인').first().click();
    await expect(page).toHaveURL(/\/login$/);
  });

  test('4-b: 소개 "시작하기" → /login', async ({ page }) => {
    await page.goto('/');
    await expect(text(page, '시작하기')).toHaveCount(2);
    await text(page, '시작하기').first().click();
    await expect(page).toHaveURL(/\/login$/);
  });

  test('4-c: 하단 "시작하기" → /login', async ({ page }) => {
    await page.goto('/');
    await expect(text(page, '시작하기')).toHaveCount(2);
    await text(page, '시작하기').last().click();
    await expect(page).toHaveURL(/\/login$/);
  });

  test('5: "어떻게 쓰나요" 클릭 → "이렇게 시작해요" 제목이 화면 안에 보임, /login 으로 이동하지 않음', async ({
    page,
  }) => {
    await page.goto('/');
    await text(page, '어떻게 쓰나요').click();

    await expect(text(page, '이렇게 시작해요')).toBeInViewport();
    await expect(page).toHaveURL(/\/(#.*)?$/);
  });

  test('6: 로그인한 상태에서도 / 는 랜딩 표시', async ({ page }) => {
    await loginAsTestOwner(page);
    await page.goto('/');

    await expect(text(page, TITLE)).toBeVisible();
    await expect(page).toHaveURL(/\/$/);
  });

  test('8: 전체 페이지 캡처 landing.png', async ({ page }) => {
    await page.goto('/');
    await expect(text(page, TITLE)).toBeVisible();
    await page.screenshot({ path: `${SHOT_DIR}/landing.png`, fullPage: true });
  });
});
