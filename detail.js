// 工序明细资源（按需动态加载，冷启首屏不传输本文件）。
import { findBatch, findProc } from './data.js';

export async function loadDetail(batchId, procId) {
  // 模拟明细资源拉取，内容由确定性数据现算，不依赖缓存。
  const batch = findBatch(batchId);
  const proc = findProc(procId);
  const r = batch.rng;
  await new Promise(res => setTimeout(res, 60));
  return {
    title: '工序明细 · ' + batch.code + ' / ' + proc.code,
    rows: [
      ['批号', batch.code],
      ['工序编号', proc.code],
      ['工序名称', proc.name],
      ['工艺版本', 'V3.' + Math.floor(r() * 9) + '.' + Math.floor(r() * 9)],
      ['标准节拍', (28 + Math.floor(r() * 40)) + ' 秒'],
      ['抽检比例', (5 + Math.floor(r() * 20)) + '%'],
      ['关键参数', '温度 ' + (180 + Math.floor(r() * 60)) + '℃ / 压力 ' + (2 + r()).toFixed(2) + ' bar'],
      ['作业班组', '装配 ' + (1 + Math.floor(r() * 6)) + ' 班'],
      ['注意事项', '同名工序须以工序编号 P' + String(proc.id).padStart(2, '0') + ' 为准，禁止凭名称签认。']
    ]
  };
}
