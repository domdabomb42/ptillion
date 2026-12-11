import { TIERS } from './rules.mjs?v=ptillion21';
export const DROP_MS = { plankton: 3400, tooclever: 3000, schooler: 3000, rare: 3400, deepcut: 4300, krillion: 4600, miss: 900 };
export const easeInOut = t => t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
export const easeOut = t => 1 - (1 - t) ** 3;
const rarityIcons = {
  miss: 'University.png',
  plankton: 'BrebuefBraveLevel.png',
  tooclever: 'TooPanther.png',
  schooler: 'Panther1.png',
  rare: 'PanthRare.png',
  deepcut: 'PantherPull.png',
  krillion: 'OneInPtillion.png',
};
export const iconFor = tier => rarityIcons[tier] || rarityIcons.miss;
// This module is loaded as presentation.mjs?v=<token>; the icons reuse that token, so a new release refetches them.
const ASSET_VERSION = new URL(import.meta.url).search;
export const iconUrl = tier => `/assets/${iconFor(tier)}${ASSET_VERSION}`;
export const tierImage = (tier, cls = '') => `<img class="${cls}" src="${iconUrl(tier)}" alt="" width="24" height="24">`;
const logDepth={plankton:8,tooclever:18,schooler:36,rare:60,deepcut:82,krillion:97};
export function diveChart(results, escape) {
  return `<div class="dive-chart" role="img" aria-label="Dive log. ${results.map((r,i)=>`Round ${i+1}: ${escape(r.answer||'miss')}, ${r.score} points`).join('. ')}.">${[0,25,50,75,100].map(n=>`<div class="chart-grid" style="top:${n}%"><span>${n===0?'0m':'−'+n}</span></div>`).join('')}<div class="dive-columns">${results.map((r,i)=>`<div class="dive-column" style="--drop:${logDepth[r.tier]??3}%;--delay:${i*90}ms;--dot-color:${TIERS[r.tier]?.color||'#43556b'}"><div class="dive-stem"></div><div class="dive-dot">${tierImage(r.tier)}</div><span>${i+1}</span></div>`).join('')}</div></div>`;
}
// Smoothed density derives solely from PTillion's own completed daily games.
export function distributionChart(dist, score, population) {
  const bins = dist?.length ? dist : Array(71).fill(0), width = 560, top = 18, baseline = 140;
  const smoothed = bins.map((_, i) => bins.reduce((s, n, j) => s + n * Math.exp(-.5 * ((i-j)/2.2) ** 2), 0));
  const max = Math.max(1, ...smoothed), points = smoothed.map((n,i)=>[i*width/(bins.length-1),baseline-n/max*(baseline-top)]);
  const path = points.map(([x,y],i)=>`${i?'L':'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' '), x=score/700*width;
  const index=Math.min(points.length-1,Math.max(0,Math.round(score/700*(points.length-1)))), y=points[index][1];
  // With no population the curve is a flat line; the empty band above it is cropped away.
  const viewBox = population ? '0 0 560 174' : `0 ${baseline - 14} 560 ${174 - baseline + 14}`;
  return `<svg viewBox="${viewBox}"${population ? '' : ' class="flat"'} role="img" aria-label="${population?`Score distribution from ${population} PTillion daily divers`:'Your score on a zero to 700 axis; population comparison is not available'}"><path d="${path} L560,140 L0,140 Z" fill="#4de3ff25"/><path d="${path}" fill="none" stroke="#4de3ff" stroke-width="2.4"/><path d="M0 140H560" stroke="#7d93b855"/>${Array.from({length:8},(_,i)=>`<path d="M${i*80} 140v6" stroke="#7d93b855"/><text x="${i*80}" y="161" text-anchor="middle" fill="#7d93b8" font-size="12">${i*100}</text>`).join('')}<path d="M${x} 140V${y}" stroke="#ff5d8f" stroke-width="2"/><circle cx="${x}" cy="${y}" r="4" fill="#ff5d8f"/><text x="${Math.max(12,Math.min(548,x))}" y="173" text-anchor="middle" fill="#ff5d8f" font-size="12" letter-spacing="2">YOU</text></svg>`;
}
