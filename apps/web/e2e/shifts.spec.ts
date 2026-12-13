import { expect, test, type Page } from '@playwright/test';
import { loginAsTestOwner } from './helpers';

const SHOT_DIR = 'test-results/screens';
const OVERLAP_MESSAGE = '이 직원은 그 시간에 이미 근무가 있어요.';
const WEEKDAY_NAMES = ['일', '월', '화', '수', '목', '금', '토'];

// 오른쪽 직원 버튼 이름은 "김민지 주 N시간" 이라 이름으로 시작하는 정규식 사용
// 실제 오늘(Asia/Seoul). 시간 고정 안 함
function seoulToday(): { y: number; m: number; d: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  const [y, m, d] = parts.split('-').map(Number);
  return { y, m, d };
}

function isoOf(y: number, m: number, d: number): string {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

// 칸 표시 형식 "2026년 12월 14일 (월)"
function labelOfToday(): string {
  const { y, m, d } = seoulToday();
  const wd = WEEKDAY_NAMES[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${y}년 ${m}월 ${d}일 (${wd})`;
}

type Ids = { storeId: string; staffA: string; staffB: string };

// 테스트 사장님의 매장 전부 삭제 → 매장 생성 → 직원 2명 API 생성 → 정시 스케줄표 탭
async function resetAndOpen(page: Page): Promise<Ids> {
  const list = await page.request.get('/api/stores');
  expect(list.status()).toBe(200);
  const stores: { id: string }[] = await list.json();
  for (const s of stores) {
    const del = await page.request.delete(`/api/stores/${s.id}`);
    expect(del.status()).toBe(204);
  }
  const created = await page.request.post('/api/stores', { data: { name: '근무 테스트 매장' } });
  expect(created.status()).toBe(201);
  const store: { id: string } = await created.json();

  const mk = async (name: string) => {
    const r = await page.request.post(`/api/stores/${store.id}/staff`, { data: { name, hourlyWage: 10500 } });
    expect(r.status()).toBe(201);
    return ((await r.json()) as { id: string }).id;
  };
  const staffA = await mk('김민지');
  const staffB = await mk('이서준');

  await page.goto(`/stores/${store.id}/schedule/weekly`);
  return { storeId: store.id, staffA, staffB };
}

// 오늘부터 적용되는 근무를 API 로 생성
async function apiAddShift(
  page: Page,
  ids: Ids,
  staffId: string,
  weekdays: number[],
  startMinute: number,
  endMinute: number,
): Promise<void> {
  const { y, m, d } = seoulToday();
  const r = await page.request.post(`/api/stores/${ids.storeId}/shifts`, {
    data: { staffId, weekdays, startMinute, endMinute, effectiveFrom: isoOf(y, m, d) },
  });
  expect(r.status()).toBe(201);
}

test.describe.configure({ mode: 'serial' });

test.describe('근무 추가·수정·삭제 화면 (03-2)', () => {
  let ids: Ids;

  test.beforeEach(async ({ page }) => {
    await loginAsTestOwner(page);
    ids = await resetAndOpen(page);
  });

  test.afterEach(async ({ page }) => {
    const list = await page.request.get('/api/stores');
    const stores: { id: string }[] = await list.json();
    for (const s of stores) await page.request.delete(`/api/stores/${s.id}`);
  });

  test('10: "근무 추가" → 직원·월·수·17:00~21:00·날짜 고르기(어제 비활성) → 저장 → 직원 선택 시 "17~21시"', async ({
    page,
  }) => {
    await expect(page.getByText('정시 스케줄표 · 매주 반복')).toBeVisible();
    await page.getByRole('button', { name: '근무 추가', exact: true }).click();

    const dialog = page.getByRole('dialog', { name: '근무 추가' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('button', { name: '취소' })).toBeVisible();
    await page.screenshot({ path: `${SHOT_DIR}/shift-add-modal.png`, fullPage: true });

    await dialog.getByLabel('직원', { exact: true }).selectOption({ label: '김민지' });
    await dialog.getByRole('button', { name: '월', exact: true }).click();
    await dialog.getByRole('button', { name: '수', exact: true }).click();
    await expect(dialog.getByRole('button', { name: '월', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(dialog.getByRole('button', { name: '수', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(dialog.getByRole('button', { name: '화', exact: true })).toHaveAttribute('aria-pressed', 'false');
    await dialog.getByLabel('시작 (30분 단위)').selectOption({ label: '17:00' });
    await dialog.getByLabel('종료 (30분 단위)').selectOption({ label: '21:00' });

    // 적용 시작일 기본값은 오늘, 칸을 누르면 달력이 열림
    const { y, m, d } = seoulToday();
    const dateField = dialog.getByLabel('적용 시작일');
    await expect(dateField).toContainText(labelOfToday());
    await dateField.click();
    await expect(dialog.getByText(`${y}년 ${m}월`, { exact: true })).toBeVisible();
    if (d === 1) {
      // 어제가 이전 달이라 이전 달로 넘겨서 확인
      await dialog.getByRole('button', { name: '이전 달' }).click();
      const prevLast = new Date(Date.UTC(y, m - 1, 0)).getUTCDate();
      await expect(dialog.getByRole('button', { name: String(prevLast), exact: true })).toBeDisabled();
      await dialog.getByRole('button', { name: '다음 달' }).click();
    } else {
      await expect(dialog.getByRole('button', { name: String(d - 1), exact: true })).toBeDisabled();
    }
    await expect(dialog.getByRole('button', { name: String(d), exact: true })).toBeEnabled();
    await page.screenshot({ path: `${SHOT_DIR}/shift-date-picker.png`, fullPage: true });

    await dialog.getByRole('button', { name: String(d), exact: true }).click();
    await dialog.getByRole('button', { name: '선택', exact: true }).click();
    await expect(dateField).toContainText(labelOfToday());

    await dialog.getByRole('button', { name: '저장', exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    await page.getByRole('button', { name: /^김민지/ }).click();
    await expect(page.getByText('김민지 근무', { exact: true })).toBeVisible();
    // 월·수 두 줄에 같은 시간 버튼
    await expect(page.getByRole('button', { name: '17~21시', exact: true })).toHaveCount(2);
    await page.screenshot({ path: `${SHOT_DIR}/shift-list.png`, fullPage: true });

    // 다시 누르면 선택 해제
    await page.getByRole('button', { name: /^김민지/ }).click();
    await expect(page.getByText('김민지 근무', { exact: true })).toHaveCount(0);
  });

  test('11: 같은 직원 월 18:00~20:00 추가 → 모달에 겹침 문구, 모달 유지', async ({ page }) => {
    await apiAddShift(page, ids, ids.staffA, [1], 17 * 60, 21 * 60);
    await page.reload();

    await page.getByRole('button', { name: '근무 추가', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: '근무 추가' });
    await dialog.getByLabel('직원', { exact: true }).selectOption({ label: '김민지' });
    await dialog.getByRole('button', { name: '월', exact: true }).click();
    await dialog.getByLabel('시작 (30분 단위)').selectOption({ label: '18:00' });
    await dialog.getByLabel('종료 (30분 단위)').selectOption({ label: '20:00' });
    await dialog.getByRole('button', { name: '저장', exact: true }).click();

    await expect(dialog.getByText(OVERLAP_MESSAGE)).toBeVisible();
    await expect(dialog).toBeVisible();
  });

  test('12: "17~21시" → 근무 수정 모달(값 채움) → 종료 22:00 저장 → "17~22시", "이 근무 삭제" → 확인창 없이 닫히고 "-"', async ({
    page,
  }) => {
    await apiAddShift(page, ids, ids.staffA, [1, 3], 17 * 60, 21 * 60);
    await page.reload();
    await page.getByRole('button', { name: /^김민지/ }).click();
    await expect(page.getByRole('button', { name: '17~21시', exact: true })).toHaveCount(2);

    // 월 줄이 먼저(월~일 순)
    await page.getByRole('button', { name: '17~21시', exact: true }).first().click();
    const dialog = page.getByRole('dialog', { name: '근무 수정' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel('시작 (30분 단위)')).toHaveValue(/.+/);
    await expect(dialog.getByLabel('시작 (30분 단위)').locator('option:checked')).toHaveText('17:00');
    await expect(dialog.getByLabel('종료 (30분 단위)').locator('option:checked')).toHaveText('21:00');
    await expect(dialog.getByRole('button', { name: '월', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(dialog.getByRole('button', { name: '수', exact: true })).toHaveAttribute('aria-pressed', 'false');
    await expect(dialog.getByRole('button', { name: '이 근무 삭제' })).toBeVisible();
    await page.screenshot({ path: `${SHOT_DIR}/shift-edit-modal.png`, fullPage: true });

    await dialog.getByLabel('종료 (30분 단위)').selectOption({ label: '22:00' });
    await dialog.getByRole('button', { name: '저장', exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByRole('button', { name: '17~22시', exact: true })).toHaveCount(1);
    await expect(page.getByRole('button', { name: '17~21시', exact: true })).toHaveCount(1);

    await page.getByRole('button', { name: '17~22시', exact: true }).click();
    const edit2 = page.getByRole('dialog', { name: '근무 수정' });
    await edit2.getByRole('button', { name: '이 근무 삭제' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByRole('button', { name: '17~22시', exact: true })).toHaveCount(0);
    // 7줄 중 근무 있는 요일은 수 하나, 나머지 6줄은 "-"
    await expect(page.getByText('-', { exact: true })).toHaveCount(6);
  });
});
