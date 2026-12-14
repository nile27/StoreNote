import { expect, test, type Page } from '@playwright/test';
import { loginAsTestOwner } from './helpers';

// 추가·변경 근무, 결근, 기록 목록 화면 (명세 04-1 기준 10~15, SCH-04, MOD-SCH-04, MOD-SCH-07)
const SHOT_DIR = 'test-results/screens';
const WEEKDAY_NAMES = ['일', '월', '화', '수', '목', '금', '토'];
const EMPTY_MESSAGE = '이번 달 기록이 없어요.';
const ABSENT_MESSAGE = '이 날은 이미 결근으로 기록돼 있어요.';
const WAGE = 10500;
const SHIFT_HOURS = 4; // 매일 10:00~14:00 → 주 28시간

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

function todayIso(): string {
  const { y, m, d } = seoulToday();
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

// 줄 날짜 표시 "12월 14일 (월)"
function rowDateLabel(): string {
  const { y, m, d } = seoulToday();
  const wd = WEEKDAY_NAMES[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${m}월 ${d}일 (${wd})`;
}

type Ids = { storeId: string; staffA: string; staffB: string };

// 테스트 사장님의 매장 전부 삭제 → 매장·직원 2명 생성 → 김민지에게 매일 10~14시 근무 → 특이사항 페이지
async function resetAndOpen(page: Page): Promise<Ids> {
  const list = await page.request.get('/api/stores');
  expect(list.status()).toBe(200);
  const stores: { id: string }[] = await list.json();
  for (const s of stores) {
    const del = await page.request.delete(`/api/stores/${s.id}`);
    expect(del.status()).toBe(204);
  }
  const created = await page.request.post('/api/stores', { data: { name: '특이사항 테스트 매장' } });
  expect(created.status()).toBe(201);
  const store: { id: string } = await created.json();

  const mk = async (name: string) => {
    const r = await page.request.post(`/api/stores/${store.id}/staff`, { data: { name, hourlyWage: WAGE } });
    expect(r.status()).toBe(201);
    return ((await r.json()) as { id: string }).id;
  };
  const staffA = await mk('김민지');
  const staffB = await mk('이서준');

  const shift = await page.request.post(`/api/stores/${store.id}/shifts`, {
    data: { staffId: staffA, weekdays: [0, 1, 2, 3, 4, 5, 6], startMinute: 600, endMinute: 600 + SHIFT_HOURS * 60, effectiveFrom: todayIso() },
  });
  expect(shift.status()).toBe(201);

  await page.goto(`/stores/${store.id}/schedule/weekly`);
  return { storeId: store.id, staffA, staffB };
}

async function apiAddChange(page: Page, ids: Ids, data: Record<string, unknown>): Promise<void> {
  const r = await page.request.post(`/api/stores/${ids.storeId}/work-changes`, {
    data: { staffId: ids.staffA, workDate: todayIso(), ...data },
  });
  expect(r.status()).toBe(201);
}

async function openNotes(page: Page): Promise<void> {
  await page.getByRole('link', { name: '특이사항', exact: true }).click();
  await expect(page.getByText(`${seoulToday().m}월 추가 및 변경 근무 기록`, { exact: true })).toBeVisible();
}

test.describe.configure({ mode: 'serial' });

test.describe('추가·변경 근무 화면 (04-1)', () => {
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

  test('10: 특이사항 탭 → "{M}월 추가 및 변경 근무 기록", 기록 없음 문구, "기록 추가"', async ({ page }) => {
    await openNotes(page);

    await expect(page).toHaveURL(new RegExp(`/stores/${ids.storeId}/schedule/notes$`));
    await expect(page.getByText(EMPTY_MESSAGE)).toBeVisible();
    await expect(page.getByRole('button', { name: '기록 추가' })).toBeVisible();
  });

  test('11: "기록 추가" → 직원·안내 상자·"+" 세 번 "+1.5시간"·메모 → 저장 → 줄에 배지·시간·메모·금액', async ({ page }) => {
    await openNotes(page);
    await page.getByRole('button', { name: '기록 추가' }).click();

    const dialog = page.getByRole('dialog', { name: '추가·변경 근무', exact: true });
    await expect(dialog).toBeVisible();
    await dialog.getByLabel('직원', { exact: true }).selectOption({ label: '김민지' });
    await expect(dialog.getByText(/김민지 · 주 28시간 근무 · 이 날만 바뀌고 근무표는 그대로예요/)).toBeVisible();

    const plus = dialog.getByRole('button', { name: '30분 늘리기' });
    await plus.click();
    await plus.click();
    await plus.click();
    await expect(dialog.getByText('+1.5시간', { exact: true })).toBeVisible();
    await dialog.getByLabel('메모').fill('마감 도움');
    await dialog.getByRole('button', { name: '저장', exact: true }).click();

    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByText(rowDateLabel())).toBeVisible();
    await expect(page.getByText('김민지', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('시간 추가', { exact: true })).toBeVisible();
    await expect(page.getByText('+1.5시간', { exact: true })).toBeVisible();
    await expect(page.getByText(/마감 도움/)).toBeVisible();
    await expect(page.getByText(/주 28시간 근무/)).toBeVisible();
    await expect(page.getByText('+15,750원', { exact: true })).toBeVisible();
    await expect(page.getByText(EMPTY_MESSAGE)).toHaveCount(0);
  });

  test('12: "−" 로 값이 0 이 되면 저장 잠금', async ({ page }) => {
    await openNotes(page);
    await page.getByRole('button', { name: '기록 추가' }).click();
    const dialog = page.getByRole('dialog', { name: '추가·변경 근무', exact: true });
    const save = dialog.getByRole('button', { name: '저장', exact: true });

    // 처음 0 → 잠금
    await expect(dialog.getByText('0시간', { exact: true })).toBeVisible();
    await expect(save).toBeDisabled();

    await dialog.getByRole('button', { name: '30분 늘리기' }).click();
    await expect(dialog.getByText('+30분', { exact: true }).or(dialog.getByText('+0.5시간', { exact: true }))).toBeVisible();
    await expect(save).toBeEnabled();

    await dialog.getByRole('button', { name: '30분 줄이기' }).click();
    await expect(dialog.getByText('0시간', { exact: true })).toBeVisible();
    await expect(save).toBeDisabled();
  });

  test('13: 근무 있는 날 골라 "결근 · 이 날 근무 삭제" → 줄에 "결근"·"−4시간", 같은 날 같은 직원 ± 저장 → 모달에 409 문구', async ({
    page,
  }) => {
    await openNotes(page);
    await page.getByRole('button', { name: '기록 추가' }).click();
    const dialog = page.getByRole('dialog', { name: '추가·변경 근무', exact: true });
    await dialog.getByLabel('직원', { exact: true }).selectOption({ label: '김민지' });

    // DatePicker 로 오늘 고르기
    const { d } = seoulToday();
    await dialog.getByLabel('날짜', { exact: true }).click();
    await dialog.getByRole('button', { name: String(d), exact: true }).click();
    await dialog.getByRole('button', { name: '선택', exact: true }).click();

    await dialog.getByRole('button', { name: '결근 · 이 날 근무 삭제' }).click();

    // 확인창 없이 저장 후 닫힘
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByText(rowDateLabel())).toBeVisible();
    await expect(page.getByText('결근', { exact: true })).toBeVisible();
    await expect(page.getByText(`−${SHIFT_HOURS}시간`, { exact: true })).toBeVisible();
    await expect(page.getByText(`−${(SHIFT_HOURS * WAGE).toLocaleString('en-US')}원`, { exact: true })).toBeVisible();

    // 같은 날 같은 직원 ± → 409
    await page.getByRole('button', { name: '기록 추가' }).click();
    const again = page.getByRole('dialog', { name: '추가·변경 근무', exact: true });
    await again.getByLabel('직원', { exact: true }).selectOption({ label: '김민지' });
    await again.getByRole('button', { name: '30분 늘리기' }).click();
    await again.getByRole('button', { name: '저장', exact: true }).click();

    await expect(again.getByText(ABSENT_MESSAGE)).toBeVisible();
    await expect(again).toBeVisible();
  });

  test('14: "수정" → MOD-SCH-07 값 채움 → 메모 바꿔 저장 → 반영, "기록 삭제" → 줄 사라짐', async ({ page }) => {
    await apiAddChange(page, ids, { minutesDelta: 60, memo: '전' });
    await page.reload();
    await openNotes(page);
    await expect(page.getByText('+1시간', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: '수정', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: '추가·변경 근무 수정', exact: true });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel('메모')).toHaveValue('전');
    await expect(dialog.getByLabel('직원', { exact: true }).locator('option:checked')).toHaveText('김민지');
    await expect(dialog.getByText('+1시간', { exact: true })).toBeVisible();
    await expect(dialog.getByRole('button', { name: '기록 삭제' })).toBeVisible();
    await expect(dialog.getByRole('button', { name: '결근 · 이 날 근무 삭제' })).toHaveCount(0);

    await dialog.getByLabel('메모').fill('후');
    await dialog.getByRole('button', { name: '저장', exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByText(/후/).first()).toBeVisible();
    await expect(page.getByText(/· 전/)).toHaveCount(0);

    await page.getByRole('button', { name: '수정', exact: true }).click();
    await page
      .getByRole('dialog', { name: '추가·변경 근무 수정', exact: true })
      .getByRole('button', { name: '기록 삭제' })
      .click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByText('+1시간', { exact: true })).toHaveCount(0);
    await expect(page.getByText(EMPTY_MESSAGE)).toBeVisible();
  });

  test('14-1: 결근 기록 수정 모달은 "결근 · 이 날 근무 전체" 표시, −/+ 없음', async ({ page }) => {
    await apiAddChange(page, ids, { isAbsence: true });
    await page.reload();
    await openNotes(page);

    await page.getByRole('button', { name: '수정', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: '추가·변경 근무 수정', exact: true });

    await expect(dialog.getByText('결근 · 이 날 근무 전체')).toBeVisible();
    await expect(dialog.getByRole('button', { name: '30분 줄이기' })).toHaveCount(0);
    await expect(dialog.getByRole('button', { name: '30분 늘리기' })).toHaveCount(0);
    await expect(dialog.getByRole('button', { name: '기록 삭제' })).toBeVisible();
  });

  test('15: 캡처 SCH-04 목록, MOD-SCH-04, MOD-SCH-07', async ({ page }) => {
    await apiAddChange(page, ids, { minutesDelta: 90, memo: '마감 도움' });
    await apiAddChange(page, ids, { staffId: ids.staffB, minutesDelta: -30 });
    await page.reload();
    await openNotes(page);
    await expect(page.getByText('+1.5시간', { exact: true })).toBeVisible();
    await page.screenshot({ path: `${SHOT_DIR}/work-changes-list.png`, fullPage: true });

    await page.getByRole('button', { name: '기록 추가' }).click();
    await expect(page.getByRole('dialog', { name: '추가·변경 근무', exact: true })).toBeVisible();
    await page.screenshot({ path: `${SHOT_DIR}/work-changes-add-modal.png`, fullPage: true });
    await page.getByRole('dialog').getByRole('button', { name: '취소' }).click();

    await page.getByRole('button', { name: '수정', exact: true }).first().click();
    await expect(page.getByRole('dialog', { name: '추가·변경 근무 수정', exact: true })).toBeVisible();
    await page.screenshot({ path: `${SHOT_DIR}/work-changes-edit-modal.png`, fullPage: true });
  });
});
