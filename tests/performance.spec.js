import { test, expect } from '@playwright/test';
import { launchBrowser } from './_browser.mjs';

test.describe('性能与几何稳定性', () => {
  test('确认键在折叠/跳转/视口 1280→420 后合成移动最多 7px', async () => {
    const browser = await launchBrowser();
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
    const moves = [];
    await page.goto('/index.html');
    await page.waitForSelector('#gridBody tr');

    const center = () => page.locator('#signBtn').boundingBox().then(r => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 }));
    const baseline = await center();

    async function sample(label) {
      const p = await center();
      const dx = +(p.x - baseline.x).toFixed(2), dy = +(p.y - baseline.y).toFixed(2);
      const dist = +Math.hypot(dx, dy).toFixed(2);
      moves.push({ label, dx, dy, dist });
      return dist;
    }

    await page.click('#jumpEnd');
    expect(await sample('横移到末端')).toBeLessThanOrEqual(7);
    await page.click('#toggleTitles');
    expect(await sample('折叠长标题')).toBeLessThanOrEqual(7);
    await page.click('#jumpStart');
    await page.click('#jumpEnd');
    expect(await sample('两次跳转后')).toBeLessThanOrEqual(7);
    await page.setViewportSize({ width: 420, height: 900 });
    await page.waitForTimeout(200);
    expect(await sample('视口改为420')).toBeLessThanOrEqual(7);
    await page.keyboard.press('Tab'); // 触发布局/焦点变化
    expect(await sample('窄屏焦点变化后')).toBeLessThanOrEqual(7);

    console.log('确认键中心点相对基线位移：', JSON.stringify(moves));
    await browser.close();
  });

  test('连续向左右跳六轮，应用留存最多比初始堆快照多 17 MiB', async () => {
    const browser = await launchBrowser();
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();
    await page.goto('/index.html');
    await page.waitForSelector('#gridBody tr');
    await page.waitForLoadState('networkidle');

    const heapUsed = () => page.evaluate(() =>
      performance.measureUserAgentSpecificMemory
        ? performance.measureUserAgentSpecificMemory().then(m => m.bytes / 1048576)
        : Promise.resolve(-1));

    // Chromium 需启用 --enable-precise-memory-info；不可用时退回 CDP Runtime 堆统计。
    const client = await context.newCDPSession(page);
    const cdpHeap = async () => {
      await client.send('HeapProfiler.collectGarbage');
      const r = await client.send('Runtime.getHeapUsage');
      return r.usedSize / 1048576;
    };

    const baseline = await cdpHeap();
    const rounds = [];
    for (let i = 0; i < 6; i++) {
      await page.click('#jumpEnd');
      await page.waitForTimeout(60);
      await page.click('#jumpStart');
      await page.waitForTimeout(60);
      rounds.push(await cdpHeap());
    }
    const finalHeap = rounds[rounds.length - 1];
    const growth = +(finalHeap - baseline).toFixed(2);
    console.log('初始堆快照：', baseline.toFixed(2), 'MiB；六轮后：', finalHeap.toFixed(2),
      'MiB；各轮：', rounds.map(x => x.toFixed(2)).join(', '));
    console.log('应用留存增长：', growth, 'MiB（上限 17 MiB）');
    expect(growth).toBeLessThanOrEqual(17);
    const ua = await heapUsed();
    console.log('measureUserAgentSpecificMemory 读数（参考，不可用为 -1）：', ua);
    await browser.close();
  });
});
