// 复查单资源（按需动态加载，冷启首屏不传输本文件）。
import { findBatch, findProc, isSealed } from './data.js';

export async function openReview(batchId, procId) {
  if (isSealed(batchId, procId)) {
    throw new Error('该记录已封存，只可查阅不可重签');
  }
  const batch = findBatch(batchId);
  const proc = findProc(procId);
  await new Promise(res => setTimeout(res, 60));
  return {
    title: '复查单 · ' + batch.code + ' / ' + proc.code + ' ' + proc.name,
    checklist: [
      '上道工序流转卡与批号一致',
      '设备点检记录在有效期内',
      '本工序工艺参数符合 V3 版作业指导书',
      '首件与末件外观无差异',
      '不合格品已隔离并登记'
    ]
  };
}

export function buildVoucher(batchId, procId, reviewer, note) {
  const batch = findBatch(batchId);
  const proc = findProc(procId);
  return {
    id: 'V-' + Date.now().toString(36).toUpperCase() + '-' + batchId + '-' + procId,
    batchId, procId,
    batchCode: batch.code, procCode: proc.code, procName: proc.name,
    reviewer: (reviewer || '').trim(), note: (note || '').trim(),
    signedAt: new Date().toISOString()
  };
}
