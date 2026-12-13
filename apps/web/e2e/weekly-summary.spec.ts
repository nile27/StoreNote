// 시간대 인원 표·직원 하이라이트·주 합계·빈 상태 (명세 03-3 기준 8~13, SCH-02·03·05)
// 표 칸 셀렉터 가정: 칸마다 data-weekday(0=일~6=토, 근무 API 와 같음), data-hour(10~21), data-count(인원),
// 선택한 직원 근무 칸은 data-highlight="true". 표 칸은 버튼이 아님
import { expect, test, type Page } from '@playwright/test';
import { loginAsTestOwner } from './helpers';

const SHOT_DIR = 'test-results/screens';
const WAGE_MESSAGE = '시급은 1원에서 1,000,000원 사이로 입력해 주세요.';

function seoulToday(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

type Ids = { storeId: string; staffA: string; staffB: string };

async function resetStore(page: Page): Promise<string> {
  const list = await page.request.get('/api/stores');
  expect(list.status()).toBe(200);
  const stores: { id: string }[] = await list.json();
  for (const s of stores) {
    const del = await page.request.delete(`/api/stores/${s.id}`);
    expect(del.status()).toBe(204);
  }
  const created = await page.request.post('/api/stores', { data: { name: '요약 테스트 매장' } });
  expect(created.status()).toBe(201);
  return ((await created.json()) as { id: string }).id;
}

async function mkStaff(page: Page, storeId: string, name: string): Promise<string> {
  const r = await page.request.post(`/api/stores/${storeId}/staff`, { data: { name, hourlyWage: 10500 } });
  expect(r.status()).toBe(201);
  return ((await r.json()) as { id: string }).id;
}

async function mkShift(
  page: Page,
  storeId: string,
  staffId: string,
  weekdays: number[],
  startMinute: number,
  endMinute: number,
): Promise<void> {
  const r = await page.request.post(`/api/stores/${storeId}/shifts`, {
    data: { staffId, weekdays, startMinute, endMinute, effectiveFrom: seoulToday() },
  });
  expect(r.status()).toBe(201);
}

// 직원 2명(김민지·이서준) 생성 후 정시 스케줄표 열기. 근무는 호출한 쪽에서 만들고 reload
async function resetWithStaff(page: Page): Promise<Ids> {
  const storeId = await resetStore(page);
  const staffA = await mkStaff(page, storeId, '김민지');
  const staffB = await mkStaff(page, storeId, '이서준');
  return { storeId, staffA, staffB };
}

const cell = (page: Page, weekday: number, hour: number) =>
  page.locator(`[data-weekday="${weekday}"][data-hour="${hour}"]`);

// 오른쪽 직원 버튼 (이름 + "주 N시간" 이라 이름으로 시작하는 정규식)
const staffButton = (page: Page, name: string) => page.getByRole('button', { name: new RegExp(`^${name}`) });

// "직원별 주간 근무 · 시급" 카드
const staffCard = (page: Page) =>
  page.locator('section').filter({ has: page.getByRole('heading', { name: '직원별 주간 근무 · 시급' }) });

test.describe.configure({ mode: 'serial' });

test.describe('시간대 인원 표·주 합계·빈 상태 (03-3)', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsTestOwner(page);
  });

  test.afterEach(async ({ page }) => {
    const list = await page.request.get('/api/stores');
    const stores: { id: string }[] = await list.json();
    for (const s of stores) await page.request.delete(`/api/stores/${s.id}`);
  });

  test('8: 직원 0명 → 빈 상태 카드, "첫 직원 추가하기" → 직원 추가 모달 → 저장하면 빈 상태 사라지고 두 카드 표시', async ({
    page,
  }) => {
    const storeId = await resetStore(page);
    await page.goto(`/stores/${storeId}/schedule/weekly`);

    await expect(page.getByText('등록된 근무표가 없습니다')).toBeVisible();
    await expect(page.getByText('먼저 직원과 시급을 추가한 뒤 요일별 근무 시간을 배정하세요.')).toBeVisible();
    // 빈 상태에서는 두 카드가 없음
    await expect(page.getByText('직원별 주간 근무 · 시급')).toHaveCount(0);
    await expect(page.getByText('정시 스케줄표 · 매주 반복')).toHaveCount(0);
    await page.screenshot({ path: `${SHOT_DIR}/schedule-empty.png`, fullPage: true });

    await page.getByRole('button', { name: '첫 직원 추가하기' }).click();
    const dialog = page.getByRole('dialog', { name: '직원 추가' });
    await expect(dialog).toBeVisible();
    await dialog.getByLabel('직원 이름').fill('김민지');
    await dialog.getByLabel('시급 (원)').fill('10500');
    await dialog.getByRole('button', { name: '저장', exact: true }).click();

    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByText('등록된 근무표가 없습니다')).toHaveCount(0);
    await expect(page.getByText('정시 스케줄표 · 매주 반복')).toBeVisible();
    await expect(page.getByText('직원별 주간 근무 · 시급')).toBeVisible();
  });

  test('9: 근무 API 생성 → 표 칸 인원(data-count), 오른쪽 "주 N시간", 직원 카드 줄, "주 합계" 줄', async ({ page }) => {
    const ids = await resetWithStaff(page);
    // 김민지: 월 11~14시, 수 10~12시 = 5시간, 52,500원
    await mkShift(page, ids.storeId, ids.staffA, [1], 11 * 60, 14 * 60);
    await mkShift(page, ids.storeId, ids.staffA, [3], 10 * 60, 12 * 60);
    // 이서준: 월 11~13시, 화 10:00~10:30 = 2.5시간, 26,250원
    await mkShift(page, ids.storeId, ids.staffB, [1], 11 * 60, 13 * 60);
    await mkShift(page, ids.storeId, ids.staffB, [2], 10 * 60, 10 * 60 + 30);
    await page.goto(`/stores/${ids.storeId}/schedule/weekly`);

    // 표: 월 11·12시 2명, 13시 1명, 14시 0명, 화 10시 1명(30분만 걸쳐도 칸 포함), 수 10·11시 1명
    await expect(cell(page, 1, 11)).toHaveAttribute('data-count', '2');
    await expect(cell(page, 1, 11)).toContainText('2명');
    await expect(cell(page, 1, 12)).toHaveAttribute('data-count', '2');
    await expect(cell(page, 1, 13)).toHaveAttribute('data-count', '1');
    await expect(cell(page, 1, 14)).toHaveAttribute('data-count', '0');
    await expect(cell(page, 2, 10)).toHaveAttribute('data-count', '1');
    await expect(cell(page, 3, 10)).toHaveAttribute('data-count', '1');
    await expect(cell(page, 3, 11)).toHaveAttribute('data-count', '1');
    await expect(cell(page, 0, 12)).toHaveAttribute('data-count', '0');
    // 7일 × 12시간
    await expect(page.locator('[data-weekday][data-hour]')).toHaveCount(84);
    await expect(page.getByText('시간대별 인원')).toBeVisible();
    await expect(page.getByText('선택한 직원 근무')).toHaveCount(0);

    // 오른쪽 직원 버튼
    await expect(staffButton(page, '김민지')).toContainText('주 5시간');
    await expect(staffButton(page, '이서준')).toContainText('주 2.5시간');

    // 직원 카드 줄 + 합계 줄
    await expect(staffCard(page).getByText('주 5시간 근무 · 주급 52,500원')).toBeVisible();
    await expect(staffCard(page).getByText('주 2.5시간 근무 · 주급 26,250원')).toBeVisible();
    await expect(staffCard(page).getByText('주 합계')).toBeVisible();
    await expect(staffCard(page).getByText('7.5시간 · 주급 합계 78,750원')).toBeVisible();
    await page.screenshot({ path: `${SHOT_DIR}/schedule-weekly.png`, fullPage: true });
  });

  test('10: 직원 선택 → 그 직원 칸만 data-highlight, 범례 "선택한 직원 근무", 다시 누르면 해제', async ({ page }) => {
    const ids = await resetWithStaff(page);
    await mkShift(page, ids.storeId, ids.staffA, [1], 11 * 60, 14 * 60);
    await mkShift(page, ids.storeId, ids.staffA, [3], 10 * 60, 12 * 60);
    await mkShift(page, ids.storeId, ids.staffB, [1], 11 * 60, 13 * 60);
    await page.goto(`/stores/${ids.storeId}/schedule/weekly`);
    await expect(cell(page, 1, 11)).toHaveAttribute('data-count', '2');
    await expect(page.locator('[data-highlight="true"]')).toHaveCount(0);

    await staffButton(page, '김민지').click();
    // 김민지 칸 5개(월 11·12·13, 수 10·11), 이서준만 일하는 칸은 없고 숫자는 전체 인원 그대로
    await expect(page.locator('[data-highlight="true"]')).toHaveCount(5);
    await expect(cell(page, 1, 11)).toHaveAttribute('data-highlight', 'true');
    await expect(cell(page, 1, 13)).toHaveAttribute('data-highlight', 'true');
    await expect(cell(page, 3, 10)).toHaveAttribute('data-highlight', 'true');
    await expect(cell(page, 1, 14)).not.toHaveAttribute('data-highlight', 'true');
    await expect(cell(page, 1, 11)).toHaveAttribute('data-count', '2');
    await expect(page.getByText('선택한 직원 근무')).toBeVisible();
    await page.screenshot({ path: `${SHOT_DIR}/schedule-weekly-staff.png`, fullPage: true });

    // 다른 직원 선택 시 이서준 칸(월 11·12시)만
    await staffButton(page, '이서준').click();
    await expect(page.locator('[data-highlight="true"]')).toHaveCount(2);
    await expect(cell(page, 1, 12)).toHaveAttribute('data-highlight', 'true');
    await expect(cell(page, 3, 10)).not.toHaveAttribute('data-highlight', 'true');

    // 다시 누르면 해제
    await staffButton(page, '이서준').click();
    await expect(page.locator('[data-highlight="true"]')).toHaveCount(0);
    await expect(page.getByText('선택한 직원 근무')).toHaveCount(0);
  });

  test('11: 근무 추가 후 새로고침 없이 표·오른쪽 시간·합계 갱신', async ({ page }) => {
    const ids = await resetWithStaff(page);
    await page.goto(`/stores/${ids.storeId}/schedule/weekly`);
    await expect(cell(page, 1, 16)).toHaveAttribute('data-count', '0');
    await expect(staffButton(page, '김민지')).toContainText('주 0시간');
    await expect(staffCard(page).getByText('주 합계')).toBeVisible();
    await expect(staffCard(page).getByText('0시간 · 주급 합계 0원')).toBeVisible();

    await page.getByRole('button', { name: '근무 추가', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: '근무 추가' });
    await dialog.getByLabel('직원', { exact: true }).selectOption({ label: '김민지' });
    await dialog.getByRole('button', { name: '월', exact: true }).click();
    await dialog.getByLabel('시작 (30분 단위)').selectOption({ label: '16:00' });
    await dialog.getByLabel('종료 (30분 단위)').selectOption({ label: '18:00' });
    await dialog.getByRole('button', { name: '저장', exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    await expect(cell(page, 1, 16)).toHaveAttribute('data-count', '1');
    await expect(cell(page, 1, 17)).toHaveAttribute('data-count', '1');
    await expect(cell(page, 1, 18)).toHaveAttribute('data-count', '0');
    await expect(staffButton(page, '김민지')).toContainText('주 2시간');
    await expect(staffCard(page).getByText('주 2시간 근무 · 주급 21,000원')).toBeVisible();
    await expect(staffCard(page).getByText('2시간 · 주급 합계 21,000원')).toBeVisible();
  });

  test('12: 직원 수정 모달에서 시급 0 → 이유 문구 표시, 저장 잠금 (빈 칸에서는 문구 없음)', async ({ page }) => {
    const ids = await resetWithStaff(page);
    await page.goto(`/stores/${ids.storeId}/schedule/weekly`);

    await staffCard(page).getByRole('button', { name: '수정', exact: true }).first().click();
    const dialog = page.getByRole('dialog', { name: '직원 수정' });
    await expect(dialog).toBeVisible();
    const wage = dialog.getByLabel('시급 (원)');
    const save = dialog.getByRole('button', { name: '저장', exact: true });
    await expect(save).toBeEnabled();

    // 빈 칸은 문구 없이 저장만 잠금
    await wage.fill('');
    await expect(save).toBeDisabled();
    await expect(dialog.getByText(WAGE_MESSAGE)).toHaveCount(0);

    await wage.fill('0');
    await expect(dialog.getByText(WAGE_MESSAGE)).toBeVisible();
    await expect(save).toBeDisabled();
  });
});
