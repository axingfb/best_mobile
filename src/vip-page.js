import {backButton} from './back-button.js';
import {escapeText as esc, formatPesos as pesos} from './html.js';
import {vipTiers, vipBenefits, vipConfig} from './vip-config.js';

const number = new Intl.NumberFormat('en-PH', {maximumFractionDigits:2});
const percent = value => number.format(value * 100) + '%';
const manilaDate = new Intl.DateTimeFormat('en-US', {timeZone:'Asia/Manila', month:'short', day:'numeric'});
const manilaTime = new Intl.DateTimeFormat('en-US', {timeZone:'Asia/Manila', hour:'numeric', minute:'2-digit', hour12:true});
const moment = time => manilaDate.format(time) + ', ' + manilaTime.format(time);
const tierById = new Map(vipTiers.map(tier => [tier.id, tier]));
const tierName = id => tierById.get(id)?.name || 'Non-VIP';
const icons = {cashback:'wallet', weekly:'calendar', upgrade:'trophy', halfMonth:'layers', monthly:'gift', daily:'clock', support:'headset'};

function activeTier(ctx) {
  const chosen = ctx.pageParams.vipAccount === ctx.state.scenario && tierById.get(ctx.pageParams.vipTier);
  return chosen || tierById.get(ctx.state.vipView.tier) || vipTiers[0];
}

export function vipProgress(v) {
  const tier = tierName(v.tier);
  const next = tierById.get(v.nextTier);
  const monthly = Boolean(v.restoreTier) || !next;
  const total = monthly ? v.monthlyXp : v.lifetimeXp;
  const target = v.restoreTier ? v.restoreTarget : monthly ? v.maintenanceTarget : next.threshold;
  const ratio = target > 0 ? Math.min(1, Math.max(0, total / target)) : 1;
  const goal = v.restoreTier ? 'Restore ' + tierName(v.restoreTier)
    : next ? 'Next tier: ' + next.name
    : total >= target ? 'Monthly target met' : 'Keep ' + tier;
  return {level:tier, monthly, total, target, ratio, goal};
}

export function vipProgressBar({monthly, total, target, ratio}) {
  return `<div class="vip-progress" role="progressbar" aria-label="${monthly ? 'Monthly qualifying wagers' : 'Lifetime qualifying wagers'}" aria-valuemin="0" aria-valuemax="${target}" aria-valuenow="${Math.min(total, target)}" aria-valuetext="${pesos(total)} of ${pesos(target)}"><span style="transform:scaleX(${ratio})"></span></div>`;
}

function tierCard(ctx) {
  const v = ctx.state.vipView;
  const progress = vipProgress(v);
  const {level, ratio} = progress;
  const maintenance = {
    monthly:true, total:v.monthlyXp, target:v.maintenanceTarget,
    ratio:v.maintenanceTarget > 0 ? Math.min(1, v.monthlyXp / v.maintenanceTarget) : 0,
    goal:'Monthly retention',
  };
  const retentionApplies = v.tier !== 'none' && v.tier !== 'bronze';
  const hasTierTarget = Boolean(v.restoreTier || v.nextTier);
  const rows = hasTierTarget ? [progress] : [maintenance];
  if (hasTierTarget && retentionApplies) rows.push(maintenance);
  return `<section class="vip-card" data-ratio="${ratio}" aria-labelledby="vip-tier-title">
    <h2 id="vip-tier-title" class="vip-tier-tag vip-tone-${v.tier}">${level}</h2>
    ${rows.map(row => `<div class="vip-summary-progress">
      <div class="vip-summary-heading"><strong>${pesos(row.total)} / ${pesos(row.target)}</strong><span>${row.goal}</span></div>
      ${vipProgressBar(row)}
    </div>`).join('')}</section>`;
}

function stateLabel(record) {
  if (record.status === 'locked') return 'Available ' + moment(record.availableAt);
  if (record.status === 'claimed') return record.mode === 'auto' ? 'Credited' : 'Claimed';
  if (record.status === 'expired') return 'Expired';
  if (record.status === 'pending') return 'Ready to claim';
  return 'Estimated';
}

function vipRecords(ctx) {
  return ctx.state.rewardView.records.filter(record => record.sourceType === 'VIP');
}

function claimButton(record) {
  return `<button type="button" class="vip-claim gd-primary" data-action="reward-claim" data-value="${esc(record.id)}" aria-label="Claim ${pesos(record.amount)} from ${esc(record.sourceName)}">Claim</button>`;
}

function rewardsSection(ctx, retainedClaims) {
  const items = vipRecords(ctx).filter(r => r.status === 'pending' || retainedClaims?.has(r.id))
    .sort((a,b) => b.availableAt - a.availableAt || a.id.localeCompare(b.id));
  if (!items.length) return '';
  return `<section class="vip-section" aria-label="Claim rewards"><div class="vip-section-heading"><h2>Claim rewards</h2>
    <button type="button" class="vip-link" data-action="nav" data-value="rewards">View all rewards</button></div>
    <ul class="vip-rewards">${items.map(r =>
    `<li data-reward-id="${esc(r.id)}" data-reward-status="${r.status}"><span class="vip-row-icon">${ctx.icon(icons[r.kind] || 'gift', 20)}</span>
      <div class="vip-reward-copy"><strong>${esc(r.sourceName)}</strong><small>${esc(r.periodLabel || tierName(r.tier))}</small>
      <b>${pesos(r.amount)}</b></div>
      ${r.status === 'pending' ? claimButton(r) : `<span class="vip-reward-state">${stateLabel(r)}</span>`}</li>`).join('')}</ul></section>`;
}

function benefitRow(ctx, tier, {id, name, unlockTier}) {
  const rule = tier.benefits[id];
  const value = !rule || id === 'support' ? '' : id === 'upgrade' ? pesos(rule.amount) : percent(rule.rate);
  return `<li class="vip-benefit-row ${rule ? '' : 'vip-locked'}">
    <span class="vip-benefit-mark">${ctx.icon(rule ? 'check' : 'lock', 12)}</span>
    <span class="vip-benefit-name">${esc(name)}${rule ? '' : `<span class="sr-only">, unlocks at ${tierName(unlockTier)}</span>`}</span>
    ${value ? `<span class="vip-benefit-value">${value}</span>` : ''}</li>`;
}

function benefits(ctx, chosen) {
  return `<div class="vip-tier-track" role="region" aria-label="Tier cards" tabindex="0">
    ${vipTiers.map(tier => {
      const rows = [...vipBenefits].sort((a, b) => Number(Boolean(tier.benefits[b.id])) - Number(Boolean(tier.benefits[a.id])));
      return `<article class="vip-tier-card vip-tone-${tier.id}" data-tier="${tier.id}" ${tier.id === chosen.id ? 'data-viewing' : ''} aria-label="${tier.name} benefits">
        <header><div class="vip-tier-label"><h3 class="vip-tier-tag">${tier.name}</h3>${tier.id === ctx.state.vipView.tier ? '<span>Your tier</span>' : ''}</div>
          <p class="vip-tier-amount">${pesos(tier.threshold)}</p><p class="vip-tier-amount-label">Qualifying wagers</p></header>
        <ul class="vip-benefit-list">${rows.map(benefit => benefitRow(ctx, tier, benefit)).join('')}</ul>
      </article>`;
    }).join('')}
  </div><ol class="vip-tier-dots" aria-label="Tier position">
    ${vipTiers.map(tier => `<li data-tier="${tier.id}" ${tier.id === chosen.id ? 'aria-current="true"' : ''}>
      <span class="sr-only">${tier.name}</span></li>`).join('')}
  </ol>`;
}

export function renderVip(ctx, retainedClaims) {
  const heading = `<header class="sports-collection-head vip-header">${backButton(ctx.icon)}<h1>VIP Club</h1></header>`;
  if (!ctx.state.loggedIn) return `<article class="wrap lobby-page vip-page">${heading}<div class="reward-empty">${ctx.icon('lock',28)}
    <p>Log in to see your VIP tier.</p><button type="button" class="gd-primary" data-action="open" data-value="login">Log in</button></div>
    ${vipFaq(ctx)}</article>`;
  const chosen = activeTier(ctx);
  return `<article class="wrap lobby-page vip-page">${heading}${tierCard(ctx)}${rewardsSection(ctx, retainedClaims)}
    <section class="vip-section"><div class="vip-section-heading"><h2>Tier benefits</h2></div>
      ${benefits(ctx, chosen)}</section>${vipFaq(ctx)}</article>`;
}

export function mountVip(main, {animateFrom, onTierChange} = {}) {
  const track = main.querySelector('.vip-tier-track');
  if (!track) return;
  const cards = [...track.children];
  const dots = [...track.nextElementSibling.children];
  const snapLeft = card => Math.min(card.offsetLeft, track.scrollWidth - track.clientWidth);
  let viewing = cards.find(card => card.hasAttribute('data-viewing'));
  track.scrollLeft = snapLeft(viewing);
  const nearestCard = left => cards.reduce((nearest, card) =>
    Math.abs(snapLeft(card) - left) < Math.abs(snapLeft(nearest) - left) ? card : nearest);
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let mouse, frame;
  function stopSettle() {
    cancelAnimationFrame(frame);
    frame = undefined;
    track.classList.remove('is-settling');
  }
  function settleAt(target) {
    const from = track.scrollLeft;
    const left = snapLeft(target);
    const distance = left - from;
    if (reducedMotion.matches || Math.abs(distance) < 1) {
      track.scrollLeft = left;
      track.classList.remove('is-dragging');
      stopSettle();
      return;
    }
    // Native snap stays off until the animation reaches the destination.
    track.classList.add('is-settling');
    track.classList.remove('is-dragging');
    const started = performance.now();
    const duration = Math.min(360, 180 + Math.abs(distance) * 0.55);
    function step(now) {
      if (!track.isConnected) { stopSettle(); return; }
      const progress = Math.min(1, (now - started) / duration);
      track.scrollLeft = from + distance * (1 - (1 - progress) ** 3);
      if (progress < 1) frame = requestAnimationFrame(step);
      else stopSettle();
    }
    frame = requestAnimationFrame(step);
  }

  // Touch and trackpads use native scrolling and snap points.
  track.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'mouse') { stopSettle(); return; }
    if (event.button !== 0) return;
    if (frame != null) track.classList.add('is-dragging');
    stopSettle();
    mouse = {id:event.pointerId, x:event.clientX, left:track.scrollLeft, lastX:event.clientX, lastAt:event.timeStamp, velocity:0};
    track.setPointerCapture(event.pointerId);
  });
  track.addEventListener('pointermove', event => {
    if (mouse?.id !== event.pointerId) return;
    const delta = event.clientX - mouse.x;
    const elapsed = event.timeStamp - mouse.lastAt;
    if (elapsed > 0) mouse.velocity = (mouse.lastX - event.clientX) / elapsed;
    mouse.lastX = event.clientX;
    mouse.lastAt = event.timeStamp;
    if (Math.abs(delta) >= 5) track.classList.add('is-dragging');
    if (track.classList.contains('is-dragging')) track.scrollLeft = mouse.left - delta;
  });
  function finishDrag(event) {
    if (mouse?.id !== event.pointerId) return;
    const {left:origin, velocity, lastAt} = mouse;
    mouse = null;
    if (!track.classList.contains('is-dragging')) return;
    const start = nearestCard(origin);
    const distance = track.scrollLeft - origin;
    const coast = event.type === 'pointerup' && event.timeStamp - lastAt < 80
      ? Math.max(-start.offsetWidth * 0.4, Math.min(start.offsetWidth * 0.4, velocity * 100)) : 0;
    let target = nearestCard(track.scrollLeft + coast);
    if (target === start && Math.abs(distance) >= start.offsetWidth * 0.2)
      target = cards[cards.indexOf(start) + Math.sign(distance)] || start;
    settleAt(target);
  }
  track.addEventListener('pointerup', finishDrag);
  track.addEventListener('pointercancel', finishDrag);
  track.addEventListener('lostpointercapture', finishDrag);
  track.addEventListener('wheel', stopSettle, {passive:true});
  track.addEventListener('scroll', () => {
    if (!track.isConnected) return;
    const next = nearestCard(track.scrollLeft);
    if (viewing === next) return;
    dots[cards.indexOf(viewing)].removeAttribute('aria-current');
    viewing = next;
    dots[cards.indexOf(viewing)].setAttribute('aria-current', 'true');
    onTierChange(viewing.dataset.tier);
  }, {passive:true});
  const card = main.querySelector('.vip-card');
  const before = Number(animateFrom?.ratio), after = Number(card.dataset.ratio);
  if (Number.isFinite(before) && before !== after && !matchMedia('(prefers-reduced-motion: reduce)').matches)
    card.querySelector('.vip-progress span').animate([{transform:`scaleX(${before})`}, {transform:`scaleX(${after})`}], {duration:240, easing:'ease-out'});
}

function vipFaq(ctx) {
  const {xpMultipliers, retentionRate, releaseHour, cashbackFrequency, claimDays} = vipConfig;
  const release = (releaseHour % 12 || 12) + ':00 ' + (releaseHour >= 12 ? 'PM' : 'AM');
  const questions = [
    ['How do bets count toward VIP progress?', `
      <p>Settled, valid Sports bets count ${xpMultipliers.Sports}× toward VIP progress. Casino bets, including Slots, count ${xpMultipliers.Casino}×. Voided bets are excluded.</p>
      <p>A ₱100 Sports bet counts as ${pesos(100 * xpMultipliers.Sports)} toward VIP. A ₱100 Casino bet counts as ${pesos(100 * xpMultipliers.Casino)}. Both count as ₱100 when calculating rewards.</p>`],
    ['How do I move up a tier?', `
      <p>Lifetime qualifying wagers carry across months and unlock tiers at the thresholds below. VIP rewards start with the next eligible wager after you unlock Bronze.</p>
      <table aria-label="Qualifying wagers for VIP upgrade and retention"><thead><tr><th scope="col">Tier</th><th scope="col">Lifetime upgrade</th><th scope="col">Monthly retention</th></tr></thead>
        <tbody>${vipTiers.map(tier => `<tr><th scope="row">${tier.name}</th><td>${pesos(tier.threshold)}</td><td>${tier.id === 'bronze' ? 'Base tier' : pesos(tier.threshold * retentionRate)}</td></tr>`).join('')}</tbody></table>
      <p>Each eligible first upgrade bonus is issued once when you unlock that tier.</p>`],
    ['How do I keep my tier?', `
      <p>From Silver onward, your monthly target is ${percent(retentionRate)} of your tier’s lifetime threshold. Your monthly qualifying wager total resets on the first day of each month in the Philippines. Your first review is at the end of the month after you unlock a new tier.</p>`],
    ['When can my tier drop or be restored?', `
      <p>At month-end, falling short of your monthly target drops you one tier, down to Bronze. Reach a previously unlocked tier’s monthly target to restore it immediately and meet its retention requirement. Restoring a tier preserves the amount already counted that month. The first upgrade bonus is awarded only once per eligible tier.</p>`],
    ['What are the cashback rates?', `
      <table aria-label="Cashback rates by VIP tier"><thead><tr><th scope="col">Tier</th><th scope="col">Cashback</th></tr></thead>
        <tbody>${vipTiers.map(tier => `<tr><th scope="row">${tier.name}</th><td>${percent(tier.benefits.cashback.rate)}</td></tr>`).join('')}</tbody></table>
      <p>Cashback settles ${esc(cashbackFrequency)}. Your rate applies to the original amount of eligible wagers settled in that period.</p>`],
    ['When are rewards calculated?', `
      <p>Daily rewards close at midnight, weekly rewards close after Sunday, and half-month rewards close after the 15th and the last day of the month. Monthly rewards close at month-end. All cutoffs use Philippine time.</p>
      <p>At cutoff, your tier determines the rate and eligibility for the entire period. When a cutoff coincides with the month-end review, your tier is reviewed first, then the reward amount is locked.</p>`],
    ['When are rewards paid?', `
      <p>Each period’s rewards are released separately at ${release} Philippine time on the day after the period ends. Depending on your tier and reward type, the amount goes to your wallet automatically or becomes available to claim. Manual rewards expire after ${claimDays} days. Wagering requirements appear before you confirm a claim.</p>`],
  ];
  return `<section class="vip-section vip-faq" aria-labelledby="vip-faq-title">
    <div class="vip-section-heading"><h2 id="vip-faq-title">VIP FAQ</h2></div>
    ${questions.map(([question, answer]) => `<details>
      <summary>${question}${ctx.icon('chevron-down', 18)}</summary>
      <div class="vip-faq-answer">${answer}</div>
    </details>`).join('')}</section>`;
}
