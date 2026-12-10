// 合成工单：60 批 × 48 道工序。确定性伪随机，保证每次冷启数据一致。
export const BATCH_COUNT = 60;
export const PROC_COUNT = 48;

// 两条同名工序（编号不同、名称相同），用于验证身份不能只靠名称。
const NAMES = [
  '来料上板', '锡膏印刷', '首件核对', 'SPI 三维锡膏检测', '贴装一线高速机',
  '贴装二线多功能机', '异形件插件', '回流焊温区复核', '回流复检', 'AOI 光学复检',
  'X-RAY 焊点抽检', '手工补焊', '板级功能测试', 'ICT 在线测试', '飞针测试',
  '程序烧录与校验', 'MAC 地址绑定', '屏蔽盖装配', '散热模组锁附', '连接器压接',
  '面板贴合与气泡检查', '超声波清洗', '三防漆涂覆', '固化炉过板', '外观全检',
  '标定工装复测', '射频校准', '音频回路测试', '摄像头调焦', '传感器零点校准',
  '电池包装配', '扭矩复核', '固件升级', '老化房上架', '老化房下架',
  '振动测试', '高低温循环', 'ESD 复测', '装箱扫码', '附件齐套核对',
  '说明书投放', '封箱贴标', '栈板码垛', 'OQC 抽样', '出货检验',
  '入库交接', '回流复检', '尾批封存归档'
];

// 确定性 PRNG（mulberry32），仅用于生成稳定的工单号/工艺参数。
function rng(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const batches = Array.from({ length: BATCH_COUNT }, (_, i) => {
  const id = i + 1;
  return { id, code: 'B' + String(2026000 + id), rng: rng(id * 9973 + 17) };
});

export const processes = NAMES.slice(0, PROC_COUNT).map((name, i) => ({
  id: i + 1, code: 'P' + String(i + 1).padStart(2, '0'), name
}));

// 同名工序对（名称相同、编号不同）。
export const duplicateName = processes
  .filter(p => processes.some(q => q.id !== p.id && q.name === p.name))
  .map(p => p.id);

// 唯一一条已封存记录：第 7 批 × 第 12 道工序。
export const SEALED = { batchId: 7, procId: 12 };

export function cellKey(batchId, procId) {
  return 'b' + batchId + '-p' + procId;
}

export function isSealed(batchId, procId) {
  return batchId === SEALED.batchId && procId === SEALED.procId;
}

export function findBatch(batchId) {
  return batches[batchId - 1];
}

export function findProc(procId) {
  return processes[procId - 1];
}
