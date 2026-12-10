import { test, expect } from '@playwright/test';

const BATCH_COUNT = 60, PROC_COUNT = 48;

// 本环境（ARM + 无 GPU 软件渲染）浏览器刚启动时偶发协议层求值返回 undefined，
// 用 expect.poll 吸收这类瞬时抖动，按 DOM 实际值收敛而不是一次性求值。
async function stableCount(page, selector) {
  await expect.poll(
    async () => await page.locator(selector).count().catch(() => -1),
    { message: '等待 ' + selector + ' 计数稳定', timeout: 8000 }
  ).toBeGreaterThan(0);
  return page.locator(selector).count();
}

test.describe('宽表复查办理', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/index.html');
    await page.waitForSelector('#gridBody tr');
  });

  test('合成工单：60 批 × 48 工序，含同名工序与一条封存记录', async ({ page }) => {
    expect(await stableCount(page, '#gridBody tr')).toBe(BATCH_COUNT);
    expect(await page.locator('#gridHead th').count()).toBe(PROC_COUNT + 1);
    expect(await page.locator('#gridBody td').count()).toBe(BATCH_COUNT * PROC_COUNT);

    const dupHeaders = await page.locator('#gridHead th .pname', { hasText: '回流复检' }).count();
    expect(dupHeaders).toBe(2); // 两条同名工序
    expect(await stableCount(page, '#gridBody td.sealed')).toBe(1);
    await expect(page.locator('#startupStats')).toContainText('2880');
  });

  test('末端跳转→折叠标题→窄屏→键盘办理：选中身份与新单一致', async ({ page }) => {
    // 选中末端工序：第 3 批 × 第 48 道工序。
    const target = page.locator('td[data-batch="3"][data-proc="48"] .cell-btn');
    await target.click();
    await expect(page.locator('#selProc')).toContainText('P48');
    await expect(page.locator('#selBatch')).toContainText('B2026003');

    // 第一次位置跳转：横移到远端。
    await page.click('#jumpEnd');
    await expect(page.locator('#grid')).toHaveJSProperty(
      'scrollLeft', await page.evaluate(() => document.querySelector('#grid').scrollWidth
        - document.querySelector('#grid').clientWidth));
    expect(await page.locator('td.selected').getAttribute('data-batch')).toBe('3');
    expect(await page.locator('td.selected').getAttribute('data-proc')).toBe('48');

    // 两次位置跳转之间折叠长标题。
    await page.click('#toggleTitles');
    await expect(page.locator('#grid')).toHaveClass(/titles-collapsed/);
    expect(await page.locator('#gridHead th .pname').first()).toBeHidden();

    // 第二次位置跳转：回首端再到末端，身份仍须保持。
    await page.click('#jumpStart');
    await page.click('#jumpEnd');
    expect(await page.locator('td.selected').getAttribute('data-proc')).toBe('48');

    // 视口由 1280 改为 420（窄屏）。
    await page.setViewportSize({ width: 420, height: 900 });
    await page.waitForTimeout(150);
    expect(await page.locator('td.selected').getAttribute('data-batch')).toBe('3');
    expect(await page.locator('td.selected').getAttribute('data-proc')).toBe('48');

    // 键盘办理：先在末端左右移动几次，再 Enter 签认，落在原单元而非近邻工序。
    await page.locator('#grid').focus();
    await page.keyboard.press('ArrowLeft');  // P47
    expect(await page.locator('td.selected').getAttribute('data-proc')).toBe('47');
    await page.keyboard.press('ArrowRight'); // 回到 P48
    expect(await page.locator('td.selected').getAttribute('data-proc')).toBe('48');
    await page.keyboard.press('Enter');

    await page.waitForSelector('.modal');
    await expect(page.locator('.modal h2')).toContainText('B2026003 / P48');
    await page.fill('.modal input', '班长-甲');
    await page.click('.modal .modal-actions button:last-child');
    await page.waitForSelector('.modal', { state: 'detached' });

    // 可见单元、选中身份和新单一致。
    await expect(page.locator('td[data-batch="3"][data-proc="48"]')).toHaveClass(/signed/);
    await expect(page.locator('td[data-batch="3"][data-proc="48"]')).toHaveClass(/selected/);
    await page.click('#openVouchers');
    await expect(page.locator('#voucherList .v-meta')).toContainText('B2026003 · P48');
  });

  test('同名工序按编号区分：签 P09 不会落到 P47', async ({ page }) => {
    await page.locator('td[data-batch="5"][data-proc="9"] .cell-btn').click();
    await page.locator('#grid').focus();
    await page.keyboard.press('Enter');
    await page.waitForSelector('.modal');
    await expect(page.locator('.modal h2')).toContainText('P09');
    await expect(page.locator('.modal h2')).not.toContainText('P47');
    await page.fill('.modal input', '班长-乙');
    await page.click('.modal .modal-actions button:last-child');
    await page.waitForSelector('.modal', { state: 'detached' });

    await expect(page.locator('td[data-batch="5"][data-proc="9"]')).toHaveClass(/signed/);
    await expect(page.locator('td[data-batch="5"][data-proc="47"]')).not.toHaveClass(/signed/);
  });

  test('封存记录可查不可重签，邻近记录照常办理', async ({ page }) => {
    const sealed = page.locator('td[data-batch="7"][data-proc="12"]');
    await sealed.locator('.cell-btn').click();
    await expect(page.locator('#selSeal')).toBeVisible();
    await expect(page.locator('#signBtn')).toBeDisabled();

    // 键盘 Enter 也不能重签，且不弹复查单。
    await page.locator('#grid').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.modal')).toHaveCount(0);
    await expect(page.locator('#live')).toContainText('封存');
    await expect(sealed).not.toHaveClass(/signed/);

    // 明细仍可查。
    await page.click('#detailBtn');
    await page.waitForSelector('.modal');
    await expect(page.locator('.modal h2')).toContainText('B2026007 / P12');
    await page.keyboard.press('Escape');
    await page.waitForSelector('.modal', { state: 'detached' });

    // 右侧近邻工序 P13 正常办理。
    await page.keyboard.press('ArrowRight');
    expect(await page.locator('td.selected').getAttribute('data-proc')).toBe('13');
    await page.keyboard.press('Enter');
    await page.waitForSelector('.modal');
    await page.fill('.modal input', '班长-丙');
    await page.click('.modal .modal-actions button:last-child');
    await page.waitForSelector('.modal', { state: 'detached' });
    await expect(page.locator('td[data-batch="7"][data-proc="13"]')).toHaveClass(/signed/);
  });

  test('重开凭条认出当班批号与工序并定位回单元', async ({ page }) => {
    await page.locator('td[data-batch="11"][data-proc="23"] .cell-btn').click();
    await page.locator('#grid').focus();
    await page.keyboard.press('Enter');
    await page.waitForSelector('.modal');
    await page.fill('.modal input', '班长-丁');
    await page.click('.modal .modal-actions button:last-child');
    await page.waitForSelector('.modal', { state: 'detached' });

    // 模拟滚动离开后重开凭条。
    await page.click('#jumpStart');
    await page.click('#openVouchers');
    await page.click('#voucherList button');
    await page.waitForSelector('.modal');
    await expect(page.locator('.modal')).toContainText('B2026011');
    await expect(page.locator('.modal')).toContainText('P23');
    await page.keyboard.press('Escape');

    // 定位回到原批号与工序。
    expect(await page.locator('td.selected').getAttribute('data-batch')).toBe('11');
    expect(await page.locator('td.selected').getAttribute('data-proc')).toBe('23');
  });
});
