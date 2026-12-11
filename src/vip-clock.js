import {vipScenarios} from './vip-config.js';

// Each replayable sample has its own clock, shared with its reward journal
// across reloads and tabs. Ordinary accounts keep the existing preview clock.
export const vipClockPrefix = 'sbet:vip-preview-time:';
const memory = new Map();
let sample = null;

export function activateVipClock(scenario) {
  sample = vipScenarios.find(item => item.id === scenario) || null;
}

export function vipPreviewNow() {
  if (!sample) return null;
  const key = vipClockPrefix + sample.id;
  let saved = memory.get(key);
  try { saved ??= localStorage.getItem(key); } catch { /* Use the tab clock. */ }
  const time = saved == null ? sample.at : Number(saved);
  return Number.isFinite(time) ? time : sample.at;
}

export function setVipPreviewTime(timestamp) {
  if (!sample) return false;
  const key = vipClockPrefix + sample.id;
  const time = timestamp == null ? Date.now() : Number(timestamp);
  if (!Number.isFinite(time)) return false;
  try { localStorage.setItem(key, String(time)); memory.delete(key); }
  catch { memory.set(key, time); }
  return true;
}
