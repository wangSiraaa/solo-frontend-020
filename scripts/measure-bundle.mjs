// 离线核算首屏代码体积（与 Playwright 网络测量互相印证）。
import { stat } from 'node:fs/promises';

const files = ['index.html', 'styles.css', 'app.js', 'data.js'];
const limit = 136 * 1024;
let total = 0;
for (const f of files) {
  const s = await stat(f);
  total += s.size;
  console.log(f.padEnd(14), s.size, 'B');
}
console.log('首屏代码合计'.padEnd(14), total, 'B / 上限', limit, 'B（', (total / 1024).toFixed(1), 'KiB）');
if (total > limit) process.exit(1);
