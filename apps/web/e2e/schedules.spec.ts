import { expect, test, type Page } from '@playwright/test';
import { loginAsTestOwner } from './helpers';

// 일정 화면 (명세 07-1 기준 11~17, CAL-01, CAL-02, MOD-CAL-01~03)
const SHOT_DIR = 'test-results/screens';
const NAME_LABEL = '이름';
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

// 서버와 같은 기준의 오늘(Asia/Seoul)
function todayIso(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}
// 오늘 줄 날짜 "12월 16일 (수)"
function todayLabel(): string {
  const [y, m, d] = todayIso().split('-').map(Number);
  return `${m}월 ${d}일 (${WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]})`;
}
function todayWeekdayName(): string {
  const [y, m, d] = todayIso().split('-').map(Number);
  return WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}

// 테스트 사장님의 매장 전부 삭제 → 매장 하나 생성
async function resetStore(page: Page): Promise<string> {
  const list = await page.request.get('/api/stores');
  expect(list.status()).toBe(200);
  const stores: { id: string }[] = await list.json();
  for (const s of stores) {
    const del = await page.request.delete(`/api/stores/${s.id}`);
    expect(del.status()).toBe(204);
  }
  const created = await page.request.post('/api/stores', { data: { name: '일정 테스트 매장' } });
  expect(created.status()).toBe(201);
  return ((await created.json()) as { id: string }).id;
}

async function apiAddSchedule(
  page: Page,
  storeId: string,
  data: { title: string; startDate: string; repeat: 'ONCE' | 'WEEKLY' | 'MONTHLY' | 'YEARLY' },
): Promise<void> {
  const r = await page.request.post(`/api/stores/${storeId}/schedules`, { data });
  expect(r.status()).toBe(201);
}

async function openCalendar(page: Page, storeId: string): Promise<void> {
  await page.goto(`/stores/${storeId}/calendar`);
  await expect(page.getByRole('heading', { name: '일정', exact: true })).toBeVisible();
}

const addButton = (page: Page) => page.getByRole('button', { name: '+ 일정 추가', exact: true });
const addDialog = (page: Page) => page.getByRole('dialog', { name: '일정 추가', exact: true });
const editDialog = (page: Page) => page.getByRole('dialog', { name: '일정 수정', exact: true });
const nameInput = (dialog: ReturnType<typeof addDialog>) => dialog.getByLabel(NAME_LABEL, { exact: true });
const saveButton = (dialog: ReturnType<typeof addDialog>) => dialog.getByRole('button', { name: '저장', exact: true });
const checkbox = (page: Page, title: string) => page.getByRole('checkbox', { name: `${title} 완료`, exact: true });

// 개수 카드: 라벨 글자가 든 div 중 "N개" 가 든 가장 안쪽
const summaryCard = (page: Page, label: string) =>
  page
    .locator('div')
    .filter({ has: page.getByText(label, { exact: true }), hasText: '개' })
    .last();

test.describe.configure({ mode: 'serial' });

test.describe('일정 화면 (07-1)', () => {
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

  test('11: 일정 0개 → CAL-02 빈 상태, "첫 일정 추가하기" → "일정 추가" 모달 (날짜 오늘, 반복 한 번)', async ({ page }) => {
    await openCalendar(page, storeId);

    await expect(page.getByText('등록된 일정이 없어요', { exact: true })).toBeVisible();
    await expect(
      page.getByText('서류 제출, 거래처 연락처럼 잊기 쉬운 일을 등록해 두세요.', { exact: true }),
    ).toBeVisible();
    await page.screenshot({ path: `${SHOT_DIR}/schedules-empty.png`, fullPage: true });

    await page.getByRole('button', { name: '첫 일정 추가하기', exact: true }).click();

    const dialog = addDialog(page);
    await expect(dialog).toBeVisible();
    await expect(nameInput(dialog)).toHaveValue('');
    await expect(dialog.getByLabel('날짜', { exact: true })).toContainText(todayLabel());
    await expect(dialog.getByLabel('반복', { exact: true }).locator('option:checked')).toHaveText('한 번');
    await expect(dialog.getByRole('button', { name: '삭제', exact: true })).toHaveCount(0);
    await page.screenshot({ path: `${SHOT_DIR}/schedules-add-modal.png`, fullPage: true });
  });

  test('12: 이름 비면 저장 잠금 → 이름 입력 후 저장 → "오늘" 묶음에 줄, 개수 카드 "1개"', async ({ page }) => {
    await openCalendar(page, storeId);
    await addButton(page).or(page.getByRole('button', { name: '첫 일정 추가하기', exact: true })).first().click();

    const dialog = addDialog(page);
    await expect(saveButton(dialog)).toBeDisabled();
    await nameInput(dialog).fill('   ');
    await expect(saveButton(dialog)).toBeDisabled();

    await nameInput(dialog).fill('서류 제출');
    await expect(saveButton(dialog)).toBeEnabled();
    await saveButton(dialog).click();

    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByText('오늘', { exact: true })).toBeVisible();
    await expect(page.getByText('서류 제출', { exact: true })).toBeVisible();
    await expect(page.getByText('한 번', { exact: true })).toBeVisible();
    await expect(page.getByText(todayLabel(), { exact: true })).toBeVisible();
    await expect(checkbox(page, '서류 제출')).not.toBeChecked();
    await expect(summaryCard(page, '오늘 할 일').getByText('1개', { exact: true })).toBeVisible();
    await expect(page.getByText('등록된 일정이 없어요')).toHaveCount(0);
  });

  test('13: 매주 일정 추가 → 반복 글자 "매주 {요일}", 날짜 표시', async ({ page }) => {
    await openCalendar(page, storeId);
    await page.getByRole('button', { name: '첫 일정 추가하기', exact: true }).click();

    const dialog = addDialog(page);
    await nameInput(dialog).fill('재고 확인');
    await dialog.getByLabel('반복', { exact: true }).selectOption({ label: '매주' });
    await saveButton(dialog).click();

    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByText('재고 확인', { exact: true })).toBeVisible();
    await expect(page.getByText(`매주 ${todayWeekdayName()}요일`, { exact: true })).toBeVisible();
    await expect(page.getByText(todayLabel(), { exact: true })).toBeVisible();
  });

  test('14: 체크박스 → 이름 취소선·" · 완료", "오늘 할 일" 줄어듦, 다시 누르면 되돌림', async ({ page }) => {
    await apiAddSchedule(page, storeId, { title: '서류 제출', startDate: todayIso(), repeat: 'ONCE' });
    await apiAddSchedule(page, storeId, { title: '거래처 연락', startDate: todayIso(), repeat: 'ONCE' });
    await openCalendar(page, storeId);

    await page.screenshot({ path: `${SHOT_DIR}/schedules-list.png`, fullPage: true });
    await expect(summaryCard(page, '오늘 할 일').getByText('2개', { exact: true })).toBeVisible();
    const name = page.getByText('서류 제출', { exact: true });

    await checkbox(page, '서류 제출').check();

    await expect(checkbox(page, '서류 제출')).toBeChecked();
    await expect(name).toHaveCSS('text-decoration-line', 'line-through');
    await expect(page.getByText('한 번 · 완료', { exact: true })).toBeVisible();
    await expect(summaryCard(page, '오늘 할 일').getByText('1개', { exact: true })).toBeVisible();
    // 다른 줄은 그대로
    await expect(checkbox(page, '거래처 연락')).not.toBeChecked();

    await checkbox(page, '서류 제출').uncheck();

    await expect(checkbox(page, '서류 제출')).not.toBeChecked();
    await expect(name).not.toHaveCSS('text-decoration-line', 'line-through');
    await expect(page.getByText('한 번 · 완료')).toHaveCount(0);
    await expect(summaryCard(page, '오늘 할 일').getByText('2개', { exact: true })).toBeVisible();
  });

  test('15: "수정" → "일정 수정" 모달에 값 채워짐 → 이름 바꿔 저장 → 반영', async ({ page }) => {
    await apiAddSchedule(page, storeId, { title: '서류 제출', startDate: todayIso(), repeat: 'WEEKLY' });
    await openCalendar(page, storeId);

    await page.getByRole('button', { name: '수정', exact: true }).click();

    const dialog = editDialog(page);
    await expect(dialog).toBeVisible();
    await expect(nameInput(dialog)).toHaveValue('서류 제출');
    await expect(dialog.getByLabel('날짜', { exact: true })).toContainText(todayLabel());
    await expect(dialog.getByLabel('반복', { exact: true }).locator('option:checked')).toHaveText('매주');
    await expect(dialog.getByRole('button', { name: '삭제', exact: true })).toHaveCount(1);
    await page.screenshot({ path: `${SHOT_DIR}/schedules-edit-modal.png`, fullPage: true });

    await nameInput(dialog).fill('서류 제출 마감');
    await saveButton(dialog).click();

    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByText('서류 제출 마감', { exact: true })).toBeVisible();
    await expect(page.getByText('서류 제출', { exact: true })).toHaveCount(0);
    await expect(page.getByText(`매주 ${todayWeekdayName()}요일`, { exact: true })).toBeVisible();
  });

  test('16: 수정 모달 "삭제" → MOD-CAL-03 (반복 문구) → "취소" 수정 모달 그대로 → "삭제" → 줄 사라짐', async ({ page }) => {
    await apiAddSchedule(page, storeId, { title: '서류 제출', startDate: todayIso(), repeat: 'WEEKLY' });
    await openCalendar(page, storeId);
    await page.getByRole('button', { name: '수정', exact: true }).click();
    await editDialog(page).getByRole('button', { name: '삭제', exact: true }).click();

    const confirm = page.getByRole('dialog', { name: '서류 제출을 삭제할까요?', exact: true });
    await expect(confirm).toBeVisible();
    await expect(
      confirm.getByText('매주 반복되는 일정이라 앞으로의 일정이 모두 사라져요.', { exact: true }),
    ).toBeVisible();
    await page.screenshot({ path: `${SHOT_DIR}/schedules-delete-confirm.png`, fullPage: true });

    await confirm.getByRole('button', { name: '취소', exact: true }).click();

    const edit = editDialog(page);
    await expect(edit).toBeVisible();
    await expect(nameInput(edit)).toHaveValue('서류 제출');
    await expect(page.getByRole('dialog', { name: '서류 제출을 삭제할까요?', exact: true })).toHaveCount(0);

    await edit.getByRole('button', { name: '삭제', exact: true }).click();
    await page.getByRole('dialog', { name: '서류 제출을 삭제할까요?', exact: true }).getByRole('button', { name: '삭제', exact: true }).click();

    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByText('서류 제출', { exact: true })).toHaveCount(0);
    await expect(page.getByText('등록된 일정이 없어요', { exact: true })).toBeVisible();
  });

  test('16: 한 번 일정 삭제 확인 문구 "일정 목록에서 사라져요." (조사 "를")', async ({ page }) => {
    await apiAddSchedule(page, storeId, { title: '세금 신고', startDate: todayIso(), repeat: 'ONCE' });
    await openCalendar(page, storeId);
    await page.getByRole('button', { name: '수정', exact: true }).click();
    await editDialog(page).getByRole('button', { name: '삭제', exact: true }).click();

    const confirm = page.getByRole('dialog', { name: '세금 신고를 삭제할까요?', exact: true });
    await expect(confirm).toBeVisible();
    await expect(confirm.getByText('일정 목록에서 사라져요.', { exact: true })).toBeVisible();
    await confirm.getByRole('button', { name: '삭제', exact: true }).click();

    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByText('세금 신고', { exact: true })).toHaveCount(0);
  });

  test('17: CAL-01 화면: 제목·버튼·카드 2개·"다가오는 일정"·"일정" 메뉴 강조, 캡처', async ({ page }) => {
    await apiAddSchedule(page, storeId, { title: '서류 제출', startDate: todayIso(), repeat: 'ONCE' });
    await openCalendar(page, storeId);

    await expect(page.getByRole('button', { name: '+ 일정 추가', exact: true })).toBeVisible();
    await expect(page.getByText('오늘 할 일', { exact: true })).toBeVisible();
    await expect(page.getByText('이번 주', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('다가오는 일정', { exact: true })).toBeVisible();
    // 비어 있는 묶음 소제목은 숨김 (오늘 일정만 있음)
    await expect(page.getByText('이후', { exact: true })).toHaveCount(0);
    await page.screenshot({ path: `${SHOT_DIR}/schedules-page.png`, fullPage: true });
  });

  test('15: 수정 모달이 열린 채 남이 먼저 수정 + 목록 다시 불러옴 → 저장 시 409 안내, 남의 수정 안 덮어씀', async ({ page }) => {
    await apiAddSchedule(page, storeId, { title: '서류 제출', startDate: todayIso(), repeat: 'ONCE' });
    await openCalendar(page, storeId);
    await page.getByRole('button', { name: '수정', exact: true }).click();
    const dialog = editDialog(page);
    await expect(nameInput(dialog)).toHaveValue('서류 제출');

    // 다른 곳에서 먼저 수정 (version 1 → 2)
    const list = await page.request.get(`/api/stores/${storeId}/schedules`);
    const body = (await list.json()) as { today: { id: string; version: number }[] };
    const id = body.today[0].id;
    const patched = await page.request.patch(`/api/stores/${storeId}/schedules/${id}`, {
      data: { title: '남이 바꿈', startDate: todayIso(), repeat: 'ONCE', version: body.today[0].version },
    });
    expect(patched.status()).toBe(200);

    // 탭 복귀(visibilitychange) 로 목록 재조회. 모달 뒤 목록에 새 이름이 들어와야 함
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange', { bubbles: true })));
    await expect(page.getByText('남이 바꿈', { exact: true })).toBeAttached();

    await nameInput(dialog).fill('내가 바꿈');
    await saveButton(dialog).click();

    await expect(dialog.getByText('다른 곳에서 먼저 바뀌었어요. 최신 내용으로 다시 불러왔어요.')).toBeVisible();
    await expect(dialog).toBeVisible();
    const after = (await (await page.request.get(`/api/stores/${storeId}/schedules`)).json()) as {
      today: { title: string; version: number }[];
    };
    expect(after.today[0]).toMatchObject({ title: '남이 바꿈', version: 2 });
  });

  test('11: 지난 한 번 일정만 있으면 빈 상태 아님, 카드는 그대로·목록은 소제목 없이 비움', async ({ page }) => {
    const past = new Date(`${todayIso()}T00:00:00Z`);
    past.setUTCDate(past.getUTCDate() - 3);
    await apiAddSchedule(page, storeId, { title: '지난 일정', startDate: past.toISOString().slice(0, 10), repeat: 'ONCE' });
    await openCalendar(page, storeId);

    await expect(page.getByText('다가오는 일정', { exact: true })).toBeVisible();
    await expect(page.getByText('등록된 일정이 없어요')).toHaveCount(0);
    await expect(page.getByText('지난 일정', { exact: true })).toHaveCount(0);
    await expect(page.getByText('오늘', { exact: true })).toHaveCount(0);
    await expect(page.getByText('이후', { exact: true })).toHaveCount(0);
    await expect(summaryCard(page, '오늘 할 일').getByText('0개', { exact: true })).toBeVisible();
  });
});
