// 测试共享：无 root ARM 环境下统一使用完整 Chromium 与本地依赖库。
import { chromium } from '@playwright/test';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';

const fullChrome = join(homedir(), '.cache/ms-playwright/chromium-1255/chrome-linux-arm64/chrome');
const pwRoot = join(homedir(), '.local/pwlibs/root');

if (existsSync(pwRoot)) {
  const dirs = new Set();
  const walk = d => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.so') || e.name.includes('.so.')) dirs.add(d);
    }
  };
  walk(pwRoot);
  process.env.LD_LIBRARY_PATH = [...dirs].join(':') +
    (process.env.LD_LIBRARY_PATH ? ':' + process.env.LD_LIBRARY_PATH : '');
}

export const launchOptions = {
  ...(existsSync(fullChrome) ? { executablePath: fullChrome } : {}),
  args: ['--disable-gpu', '--disable-dev-shm-usage', '--no-sandbox',
    '--disable-software-rasterizer', '--disable-crash-reporter',
    '--disable-extensions', '--disable-background-networking']
};

export function launchBrowser() {
  return chromium.launch(launchOptions);
}
