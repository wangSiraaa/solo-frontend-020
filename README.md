# 电子装配复查交接台（fe-sec-020）

面向装配班长的工序复查单办理台：60 批 × 48 道工序的宽表，支持横向远端跳转、
长标题折叠、窄屏键盘办理，选中身份始终按「批号 + 工序号」复合键锁定，不会因
滚动、折叠或视口变化漂移到近邻工序。

## 运行

```bash
npm install
npx playwright install chromium     # 浏览器
npm start                           # http://127.0.0.1:8123/index.html
npm test                            # 12 项端到端验收
npm run size                        # 离线核算首屏代码体积
```

无 root 的 ARM 环境下，系统库解压在 `~/.local/pwlibs/root`，由
`playwright.config.js` 与 `tests/_browser.mjs` 自动注入 `LD_LIBRARY_PATH`，
并优先使用完整 Chromium（headless shell 在该环境渲染器不稳定）。

## 数据模型（data.js）

- 60 批（B2026001…B2026060）× 48 道工序（P01…P48），共 2880 个单元。
- 两条同名工序：P09 与 P47 都叫「回流复检」，编号不同——身份只认编号。
- 一条已封存记录：B2026007 / P12，可查明细，禁止重签。
- 全部数据由确定性 PRNG 现算，新用户无任何历史缓存。

## 关键设计

- **选中身份不漂移**：`app.js` 只维护 `selected = {batchId, procId}` 复合键，
  键盘方向键/Enter、鼠标点选、跳转、折叠、视口变化全部读写这一状态，
  从不按视口坐标取格。
- **懒加载**：`detail.js`（工序明细）与 `review.js`（复查单/凭条构造）仅在
  点击「查看明细 / 签复查单」时动态 `import()`，首屏不传输。
- **封存双保险**：UI 禁用确认键，资源层 `openReview` 对封存记录直接抛错。
- **确认键几何稳定**：`#signBtn` 左锚定 `position:fixed`、宽度固定，
  视口 1280→420、折叠标题、横向跳转后中心点位移实测 0px（限值 7px）。
- **凭条持久化**：写入 `localStorage`；无凭条时主动 removeItem，
  保证新用户冷启 localStorage 为空。重开凭条按批号/工序号定位回原单元。
- **模态焦点归还**：任何路径关闭模态后焦点统一回到宽表，方向键继续驱动表格。

## 验收指标（实测，见测试日志）

| 要求 | 限值 | 实测 |
| --- | --- | --- |
| 冷启代码传输 | ≤ 136 KiB | 22242 B（约 21.7 KiB，4 个首屏文件） |
| 冷启 2.8s 内不加载 detail/review | 0 请求 | 0；操作后才发起 |
| 首屏宽表就绪 | < 2.8s | 约 0.11s |
| 确认键合成位移 | ≤ 7px | 0px（5 个采样点） |
| 六轮左右跳转堆增长 | ≤ 17 MiB | 约 0.33 MiB（CDP 堆快照，GC 后） |
| 重开凭条额外读取 | 记录 | 0 B，纯本地状态 |

## 文件

- `index.html / styles.css / app.js / data.js`：首屏代码。
- `detail.js / review.js`：按需动态加载块。
- `serve.mjs`：零依赖静态服务器（no-store，便于冷启测量）。
- `tests/`：Playwright 验收（冷启资源、宽表交互、性能几何）。
