import { defineConfig } from '@playwright/test';
import { readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';

// 无 root 环境：把用户目录下解压的系统依赖库注入浏览器启动环境。
const pwRoot = join(homedir(), '.local/pwlibs/root');
if (existsSync(pwRoot)) {
  const dirs = [];
  const walk = d => { for (const e of readdirSync(d, { withFileTypes: true })) {
    const p = join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name.endsWith('.so') || e.name.includes('.so.')) dirs.push(d);
  } };
  walk(pwRoot);
  const extra = [...new Set(dirs)].join(':');
  process.env.LD_LIBRARY_PATH = extra + (process.env.LD_LIBRARY_PATH ? ':' + process.env.LD_LIBRARY_PATH : '');
}

// ARM 环境下 headless shell 渲染器不稳定（上下文销毁挂起、求值返回 undefined），
// 改用完整 Chromium 的新版无头模式。
const fullChrome = join(homedir(),
  '.cache/ms-playwright/chromium-1255/chrome-linux-arm64/chrome');

export default defineConfig({
  testDir: './tests',
  timeout: 60000,
  retries: 1,
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:8123',
    headless: true,
    trace: 'off',
    launchOptions: {
      ...(existsSync(fullChrome) ? { executablePath: fullChrome } : {}),
      args: [
        '--disable-gpu',
        '--disable-dev-shm-usage',
        '--no-sandbox',
        '--disable-software-rasterizer',
        '--disable-crash-reporter',
        '--disable-extensions',
        '--disable-background-networking'
      ]
    }
  },
  webServer: {
    command: 'node serve.mjs 8123',
    url: 'http://127.0.0.1:8123/index.html',
    reuseExistingServer: !process.env.CI,
    timeout: 20000
  }
});
