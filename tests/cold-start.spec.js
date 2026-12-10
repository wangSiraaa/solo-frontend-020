import { test, expect } from '@playwright/test';
import { launchBrowser } from './_browser.mjs';

const CODE_LIMIT = 136 * 1024; // 一百三十六 KiB
const LAZY_RE = /(detail|review)\.js/;
const CODE_RE = /\.(js|css|html)(\?|$)/;

// 吸收本环境浏览器刚启动时偶发的协议层求值 undefined。
async function stableCount(page, selector, expected) {
  await expect.poll(
    async () => await page.locator(selector).count().catch(() => -1),
    { timeout: 8000 }
  ).toBe(expected);
}

async function freshContext() {
  const browser = await launchBrowser();
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  return { browser, context };
}

test.describe('新用户冷启动', () => {
  test('无历史缓存：localStorage 为空', async ({ page }) => {
    await page.goto('/index.html');
    const store = await page.evaluate(() => ({ ...localStorage }));
    expect(store).toEqual({});
  });

  test('冷启 2.8 秒内首屏可交互（宽表已就绪）', async ({ page }) => {
    const t0 = Date.now();
    await page.goto('/index.html');
    await page.waitForSelector('#gridBody tr');
    const readyMs = Date.now() - t0;
    console.log('首屏宽表就绪耗时：', readyMs, 'ms（上限 2800 ms）');
    expect(readyMs).toBeLessThan(2800);
    await stableCount(page, '#gridBody tr', 60);
  });

  test('2.8 秒内不加载工序明细或复查资源', async () => {
    const { browser, context } = await freshContext();
    const page = await context.newPage();
    const lazyUrls = [];
    // 监听器必须在导航/任何点击之前注册，避免错过瞬时动态 import 请求。
    page.on('request', req => { if (LAZY_RE.test(new URL(req.url()).pathname)) lazyUrls.push(req.url()); });
    const detailRequested = page.waitForRequest(r => /detail\.js/.test(r.url()), { timeout: 10000 });

    await page.goto('/index.html');
    await page.waitForTimeout(2800);

    expect(lazyUrls, '2.8s 内不应出现 detail.js / review.js 请求').toEqual([]);
    // 主动操作后才允许懒加载。
    await page.click('#detailBtn');
    await detailRequested;
    expect(lazyUrls.length).toBe(1);
    await browser.close();
  });

  test('冷启代码传输不超过 136 KiB', async () => {
    const { browser, context } = await freshContext();
    const page = await context.newPage();
    const codeBytes = [];
    page.on('response', async resp => {
      const path = new URL(resp.url()).pathname;
      if (CODE_RE.test(path) && !LAZY_RE.test(path)) {
        codeBytes.push({ path, len: (await resp.body()).length });
      }
    });

    await page.goto('/index.html');
    await page.waitForLoadState('networkidle');
    const total = codeBytes.reduce((s, x) => s + x.len, 0);
    console.log('冷启代码资源：', codeBytes.map(x => x.path + '=' + x.len + 'B').join(', '));
    console.log('冷启代码传输合计：', total, 'B，上限', CODE_LIMIT, 'B');
    expect(total).toBeLessThanOrEqual(CODE_LIMIT);
    await browser.close();
  });

  test('冷启与重开凭条的读取量被记录', async () => {
    const { browser, context } = await freshContext();
    const page = await context.newPage();
    // 冷进阶段只统计首屏（networkidle 之前）的代码资源。
    const coldReads = [];
    const reopenReads = [];
    const onCold = async resp => {
      const path = new URL(resp.url()).pathname;
      if (CODE_RE.test(path)) coldReads.push({ path, len: (await resp.body()).length });
    };
    page.on('response', onCold);

    await page.goto('/index.html');
    await page.waitForLoadState('networkidle');
    page.off('response', onCold);

    // 签一张单制造凭条（此阶段的懒加载不计入冷进）。
    await page.click('#signBtn');
    await page.waitForSelector('.modal input');
    await page.fill('.modal input', '值班员-冷启测试');
    await page.click('.modal .modal-actions button:last-child');
    await page.waitForSelector('.modal', { state: 'detached' });

    // 重开凭条：单独统计本轮网络读取（预期为 0，凭条走本地持久化状态）。
    page.on('response', async resp => {
      const path = new URL(resp.url()).pathname;
      if (CODE_RE.test(path)) reopenReads.push({ path, len: (await resp.body()).length });
    });
    await page.click('#openVouchers');
    await page.click('#voucherList button');
    await page.waitForSelector('.modal');
    await page.waitForTimeout(100);

    const coldTotal = coldReads.reduce((s, x) => s + x.len, 0);
    const reopenTotal = reopenReads.reduce((s, x) => s + x.len, 0);
    console.log('冷进读取量：', coldTotal, 'B（', coldReads.map(x => x.path).join(', '), '）');
    console.log('重开凭条读取量：', reopenTotal, 'B（',
      reopenReads.length ? reopenReads.map(x => x.path + '=' + x.len + 'B').join(', ') : '0B，纯本地状态', '）');
    expect(coldReads.map(x => x.path)).not.toContain('/detail.js');
    expect(coldReads.map(x => x.path)).not.toContain('/review.js');
    expect(coldTotal).toBeLessThanOrEqual(CODE_LIMIT);
    expect(reopenTotal).toBe(0);
    await expect(page.locator('.modal h2')).toContainText('凭条 V-');
    await browser.close();
  });
});
