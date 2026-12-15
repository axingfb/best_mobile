// Run with SBET_URL pointing to serve.mjs. Substitute the config response in an isolated browser only.
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {chromium} = require(require.resolve('playwright', {paths:[
  process.cwd(), process.env.HOME + '/.cache/codex-runtimes/codex-primary-runtime/dependencies/node',
]}));
const base = process.env.SBET_URL || 'http://127.0.0.1:4187/';
const source = readFileSync('src/player-config.js','utf8');

async function checks(browser) {
  const page = await browser.newPage({viewport:{width:402,height:874},timezoneId:'Asia/Manila',isMobile:true,hasTouch:true});
  const errors = [];
  page.on('pageerror', e => {errors.push(e.message); console.error(e);});
  page.on('response', r => {if (r.status() >= 400) errors.push(r.url());});
  page.setDefaultTimeout(7000);
  let patch = {};
  await page.route('**/src/player-config.js', route => route.fulfill({contentType:'text/javascript',
    body:source + '\nObject.assign(playerConfig,' + JSON.stringify(patch) + ');'}));
  const $ = selector => page.locator(selector);
  const text = selector => $(selector).innerText();
  async function visit(query, next) {
    if (next) patch = next;
    if (query == null) await page.reload();
    else await page.goto(base + query);
    await $('#app-base').waitFor();
    await $('#brand-loading').waitFor({state:'hidden'});
    assert.deepEqual(errors, []);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth &&
      document.querySelector('#content').scrollWidth <= innerWidth + 1), 'page too wide at ' + page.url());
  }
  const security = async status => {
    await $('[data-tab="Security"]').click();
    assert.equal(await $('.kyc-row').getAttribute('data-review'), status);
  };
  const wagering = $('.wallet-balance .wallet-wagering');
  const notice = $('.wallet-withdraw-notice:visible');
  const submit = $('[data-action=ac-submit]');
  const checkBalance = async () => {
    await wagering.waitFor();
    assert.equal((await wagering.textContent()).trim(),'Wagering Requirements');
    assert.equal(await $('.wallet-available, .wallet-help, #wallet-limits').count(),0);
    assert.doesNotMatch(await text('#overlay'),/Available to withdraw/i);
  };
  const withdraw = async () => {
    await $('.wallet-trigger').click();
    await checkBalance();
    assert.equal(await notice.count(),0);
    await $('#wallet-amount').fill('20');
    assert.ok(await submit.isEnabled());
    await $('.wallet-mode[data-value="Withdrawal"]').click();
    await checkBalance();
  };
  const checkKyc = async reason => {
    assert.equal(await notice.count(),1);
    assert.equal(await notice.getAttribute('data-action'),'ac-withdraw-kyc');
    assert.match(await notice.innerText(),/KYC/);
    assert.match(await notice.innerText(),reason);
    await $('[data-action=ac-channel][data-value=Maya]').tap();
    await $('[data-action=ac-amount][data-value="20"]').tap();
    assert.equal(await $('#wallet-amount').inputValue(),'20');
    assert.ok(await submit.isDisabled());
    await $('#wallet-amount').fill('25.50');
    assert.equal(await $('.wallet-channel[aria-pressed=true]').getAttribute('data-value'),'Maya');
    assert.ok(await submit.isDisabled());
    assert.equal(await notice.count(),1);
    assert.doesNotMatch(await text('#overlay'), /Wager ₱|more to withdraw/i);
    assert.equal(await $('.ac-validation:visible').count(),0);
    assert.ok(await notice.evaluate(el => el.getBoundingClientRect().bottom <=
      document.querySelector('[data-action=ac-submit]').getBoundingClientRect().top));
  };
  const menu = async name => {
    await $('#dock [data-value="menu"]').click();
    await $('#overlay [data-value="' + name + '"]').first().click();
    await $('#overlay').waitFor({state:'hidden'});
  };

  await visit('?personal=account&kyc=approved', {preset:'custom',kyc:'basic',wagering:'active',vip:{tier:'none'}});
  assert.ok(!page.url().includes('kyc='));
  await $('.settings-profile').waitFor();
  await security('basic');
  await withdraw();
  await checkKyc(/complete/i);
  await wagering.click();
  await $('.wr-summary').waitFor();
  assert.deepEqual(await $('.wr-summary dd').allInnerTexts(), ['₱1,000.00','₱4,000.00']);
  await page.goBack();
  await checkBalance();
  assert.equal(await $('#wallet-amount').inputValue(),'25.50');
  assert.ok(await submit.isDisabled());
  await $('[data-action=ac-withdraw-kyc]').click();
  await $('.kyc-form').waitFor();
  await page.goBack();
  await $('.kyc-row[data-review=basic]').waitFor();
  console.log('Basic KYC, obsolete link, active wagering and wallet return passed');

  await visit('?personal=account&kyc=rejected', {preset:'custom',displayName:'Kai',memberId:'SB-1234',kyc:'approved',
    vip:{tier:'gold'}, wagering:'complete', walletPasswordSet:true, loginPasswordSet:false, checkedIn:true, freeSpinsClaimed:true});
  assert.equal(await $('input[name=nickname]').inputValue(),'Kai');
  assert.match(await text('.settings-profile'),/SB-1234/);
  await security('approved');
  assert.equal(await text('[data-kind=wallet]'),'Change');
  assert.equal(await text('[data-kind=login]'),'Set up');
  await $('.kyc-row').click();
  await $('.kyc-approved').waitFor();
  await page.goBack();
  await $('.kyc-row').waitFor();
  await withdraw();
  assert.equal(await notice.count(),0);
  await $('[data-action=ac-amount][data-value="20"]').click();
  assert.ok(await $('[data-action=ac-submit]').isEnabled());
  await wagering.click();
  await $('.wr-cleared').waitFor();
  assert.match(await text('.wr-past'), /Completed/);
  await menu('vip');
  assert.equal(await text('#vip-tier-title'),'Gold');
  assert.equal(await $('.vip-tier-card[data-viewing]').getAttribute('data-tier'),'gold');
  await menu('tasks');
  assert.match(await text('[data-task-id="kyc"]'), /Claim/);
  await $('[data-action=task-tab][data-value=daily]').click();
  assert.match(await text('[data-task-id="check-in"]'), /Auto-credited/);
  await $('.header-inbox').click();
  await $('.inbox-page').waitFor();
  assert.match(await text('.inbox-page'), /Identity verified/);
  assert.match(await text('.inbox-page'), /Welcome to Gold/);
  assert.match(await text('.inbox-page'), /VIP invite/);
  await $('.inbox-read').click();
  await visit(null);
  assert.ok(await $('.inbox-read').isDisabled());
  await visit('?promos=christmas-free-spins');
  await $('.promotion-claimed').waitFor();
  console.log('Approved KYC, Gold, passwords, history, Tasks, Inbox, promotion and reload passed');

  await page.setViewportSize({width:390,height:844});
  await visit('?personal=account', {preset:'custom',kyc:'review',wagering:'partial',balance:975.25,processingWithdrawal:true,vip:{tier:'silver'},inbox:'read'});
  await security('review');
  assert.equal(await $('.header-inbox .unread-dot').count(),0);
  assert.match(await text('.wallet-trigger'), /975.25/);
  await withdraw();
  await checkKyc(/under review/i);
  assert.doesNotMatch(await text('#overlay'),/₱450\.00/);
  await $('[data-action=ac-withdraw-kyc]').click();
  await $('.kyc-row[data-review=review]').waitFor();
  await page.goBack();
  await checkBalance();
  await visit('?tasks=starter');
  assert.match(await text('[data-task-id=kyc]'), /Under review/);
  await visit('?preview');
  await $('[data-action=ac-approve-kyc]').click();
  await visit('?personal=account');
  await security('approved');
  await $('.kyc-row').click();
  await $('.kyc-approved').waitFor();
  await page.goBack();
  await $('.kyc-row').waitFor();
  await withdraw();
  assert.equal(await notice.count(),1);
  assert.match(await notice.innerText(),/₱450\.00/);
  assert.doesNotMatch(await notice.innerText(),/KYC/);
  await $('#wallet-amount').fill('25.50');
  assert.ok(await submit.isDisabled());
  console.log('Under review, wallet restrictions, approval and saved state passed');

  await page.setViewportSize({width:320,height:700});
  await visit('?inbox=system',{preset:'custom',kyc:'rejected',wagering:'empty',vip:{tier:'diamond'},inbox:'unread',processingWithdrawal:true});
  await $('.inbox-toggle[data-value="system:kyc-rejected"]').click();
  await $('.inbox-action[data-value="system:kyc-rejected"]').click();
  await $('.kyc-form').waitFor();
  await page.goBack();
  await $('.inbox-page').waitFor();
  await withdraw();
  await checkKyc(/resubmit/i);
  await $('[data-action=ac-withdraw-kyc]').click();
  await $('.kyc-form').waitFor();
  await page.goBack();
  await $('.kyc-row[data-review=rejected]').waitFor();
  await menu('tasks');
  assert.match(await text('[data-task-id=withdrawal]'),/Processing/);
  await menu('vip');
  assert.equal(await text('#vip-tier-title'),'Diamond');
  await visit(null,{preset:'custom',kyc:'basic',vip:{tier:'bronze'},inbox:'empty',recentGames:0,favorites:0});
  assert.equal(await text('#vip-tier-title'),'Bronze');
  assert.equal(await $('.vip-tier-card[data-viewing]').getAttribute('data-tier'),'bronze');
  await $('.header-inbox').click();
  await $('.inbox-messages .reward-empty').waitFor();
  console.log('Rejected KYC, resubmission, pending transfer, VIP switch and empty inbox passed');

  await visit('?personal=account&kyc=approved',{preset:'guest'});
  await $('.login-trigger').waitFor();
  assert.equal(await $('.wallet-trigger').count(),0);
  await visit(null,{preset:'new-player'});
  await security('basic');
  await visit('?personal=transactions');
  assert.match(await text('.tx-results'), /No transactions found/);
  await visit('?personal=my-bets');
  await $('.bets-empty').waitFor();
  await visit('?invite=home',{preset:'custom',referral:'locked',isAgent:false,wagering:'empty',sampleHistory:false});
  assert.equal(await $('.invite-progress [role=progressbar]').getAttribute('aria-valuenow'),'2');
  await visit('?personal=transactions');
  assert.match(await text('.tx-results'), /No transactions found/);

  const member = {preset:'custom',kyc:'approved',referral:'active',displayName:'Kai',isAgent:false,subAgentCount:3};
  const directCount = $('.af-team .af-metric').filter({hasText:'Direct Sub-agents'}).locator('dd');
  const agents = $('[data-action=afp-agent]');
  const agentIds = () => agents.evaluateAll(rows => rows.map(row => row.dataset.value));
  const checkInviteEntry = async visible => {
    await $('#dock [data-value=menu]').click();
    await $('.drawer [data-value=affiliate]').waitFor();
    assert.equal(await $('.drawer [data-value=invite]').count(),visible ? 1 : 0);
    await page.goBack();
    await $('#overlay').waitFor({state:'hidden'});
  };
  await visit('?affiliate=overview',member);
  await $('[data-action=afp-apply]').waitFor();
  await checkInviteEntry(true);
  await visit('?affiliate=overview',{...member,isAgent:true,subAgentCount:0});
  assert.equal(await directCount.innerText(),'0');
  await $('[data-value=af-agents]').click();
  await page.getByText('No sub-agents yet',{exact:true}).waitFor();
  assert.equal(await agents.count(),0);

  await visit('?invite=home',{...member,isAgent:true});
  assert.equal(await text('.af-user strong'),'Kai');
  assert.equal(await directCount.innerText(),'3');
  await checkInviteEntry(false);
  await $('[data-value=af-agents]').click();
  await agents.first().waitFor();
  const ids = await agentIds();
  assert.equal(ids.length,3);
  assert.equal(new Set(ids).size,3);
  await agents.last().click();
  assert.equal(await $('[data-action=afp-rate]').getAttribute('data-value'),ids.at(-1));
  await $('.af-page .sbet-back').click();
  await agents.first().waitFor();
  await visit(null);
  assert.deepEqual(await agentIds(),ids);
  await visit('?affiliate=overview',{...member,preset:'affiliate-a'});
  assert.match(await text('.af-page'),/Commission/);
  assert.equal(await text('.af-user strong'),'Alonzo');
  assert.equal(await directCount.innerText(),'2');
  console.log('Member and agent menus, empty team, direct sub-agent count, details, reload and preset isolation passed');

  await visit('?personal=account',{preset:'custom',kyc:'basic',restricted:true});
  await security('basic');
  await $('.wallet-trigger').click();
  assert.match(await text('#overlay'), /Wallet paused/);
  await checkBalance();
  assert.ok(await $('[data-action=ac-open][data-value=support]').isVisible());
  await visit('?preview');
  await $('[data-action=ac-scenario][data-value=guest]').click();
  await $('.login-trigger').waitFor({state:'attached'});
  await $('[data-action=ac-scenario][data-value=custom]').click();
  await $('.wallet-trigger').waitFor({state:'attached'});
  assert.deepEqual(errors,[]);
  await visit('?scenario=guest&personal=account&kyc=approved');
  await $('.login-trigger').waitFor();
  await visit(null, {preset:'custom', kyc:'rejected', referral:'auto', wagering:'complete', balance:600});
  await security('rejected');
  assert.match(await text('.wallet-trigger'), /600.00/);
  await withdraw();
  await checkKyc(/resubmit/i);
  assert.deepEqual(errors,[]);
  console.log('Guest, new member, referral, affiliate, restriction, local sample switch, config priority and 3 widths passed');
}
(async () => {
  const browser = await chromium.launch({channel:'chrome'});
  try { await checks(browser); } finally { await browser.close(); }
})().catch(e => {console.error(e); process.exitCode = 1;});
