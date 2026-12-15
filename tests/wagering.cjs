// Run against node serve.mjs 4718 with an isolated Chrome context.
const assert = require('node:assert/strict');
const {chromium} = require(require.resolve('playwright', {paths:[
  process.cwd(), process.env.HOME + '/.cache/codex-runtimes/codex-primary-runtime/dependencies/node',
]}));
const base = process.env.SBET_URL || 'http://127.0.0.1:4718/';

async function check(browser) {
  const page = await browser.newPage({viewport:{width:390,height:844}, timezoneId:'Asia/Manila',
    isMobile:true, hasTouch:true, permissions:['clipboard-read','clipboard-write']});
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.setDefaultTimeout(5000);
  const $ = selector => page.locator(selector);
  const click = selector => $(selector).click();
  const submit = $('[data-action="ac-submit"]');
  const field = $('#wallet-amount');
  const link = $('.wallet-balance .wallet-wagering');
  const notice = $('.wallet-withdraw-notice');
  const withdraw = '[data-action="ac-mode"][data-value="Withdrawal"]';
  const deposit = '[data-action="ac-mode"][data-value="Deposit"]';
  const history = $('.wr-history');
  const summary = $('.wr-summary');
  const visit = async query => {
    await page.goto(base + '?' + query);
    await $('#brand-loading').waitFor({state:'hidden'});
  };
  async function openList() {
    await link.click();
    await summary.waitFor();
    assert.equal(await $('#personal-title').innerText(),'Wagering Requirements');
    assert.equal(await $('#overlay').isVisible(),false);
  }
  async function back(mode = withdraw) {
    await click('.personal-page .sbet-back');
    await link.waitFor();
    assert.equal(await $(mode).getAttribute('aria-pressed'),'true');
  }
  async function fits(label) {
    for (const [width,height] of [[360,740],[390,844],[430,932]]) {
      await page.setViewportSize({width,height});
      await page.waitForTimeout(240);
      const overflow = await page.evaluate(() => {
        const target = document.querySelector('#overlay:not([hidden]) .sheet, .wagering');
        return [target,...target.querySelectorAll('*')].filter(el => el.clientWidth &&
          (el.scrollWidth > el.clientWidth + 1 || el.getBoundingClientRect().right > innerWidth + 1))
          .map(el => el.outerHTML.slice(0,100));
      });
      assert.deepEqual(overflow,[],label+' '+width+'px '+overflow);
      if (process.env.SBET_SHOTS) await page.screenshot({path:process.env.SBET_SHOTS+'/wr-'+label+'-'+width+'.png'});
    }
  }
  async function checkTotals(wagered, required) {
    assert.deepEqual(await summary.locator('dt').allInnerTexts(), ['Wagered','Required']);
    assert.deepEqual(await summary.locator('dd').allInnerTexts(), [wagered,required]);
    assert.doesNotMatch(await summary.innerText(), /%|Remaining/);
  }
  async function filter(value) {
    await click('.wr-filter summary');
    await click('[data-option="'+value+'"]');
    assert.equal(await $('.wr-filter details').evaluate(el => el.open),false);
  }

  await visit('wagering=complete&rewards=pending');
  await click('.avatar-trigger');
  await click('.profile [data-value="wallet"]');
  await openList();
  assert.ok(await $('.wr-cleared').isVisible());
  await back(deposit);
  await click(withdraw);
  assert.equal(await link.innerText(),'Wagering Requirements');
  assert.equal(await notice.count(),0);
  await click('.sheet-head [data-action="close"]');
  await click('[data-action="reward-claim"][data-value="task:kyc"]');
  await click('#global-toast button');
  await click('.avatar-trigger');
  await click('.profile [data-value="wallet"]');
  await click(withdraw);
  await openList();
  await checkTotals('₱0.00','₱5.00');
  assert.equal(await $('.wr-active h3').innerText(),'Bonus');
  const {bonusOrderId} = await import('../src/transaction-ids.js');
  const rewardId = bonusOrderId('task:kyc');
  await back();
  await click('.sheet-head [data-action="close"]');
  await click('.avatar-trigger');
  await click('.profile [data-value="records"]');
  await click('[data-tx-tab="Bonuses"]');
  await click('[data-copy="'+rewardId+'"]');
  await $('#global-toast:not([hidden])').waitFor();
  assert.equal(await $('.toast-message').innerText(),'Copied');
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), rewardId);
  console.log('✓ Manual reward, profile Wallet and linked transaction');

  await visit('scenario=recent');
  await click('.wallet-trigger');
  assert.ok(await link.isVisible());
  assert.equal(await notice.count(),0);
  await click(withdraw);
  await click('[data-action="ac-amount"][data-value="100"]');
  assert.ok(await submit.isDisabled());
  await click('[data-action="ac-channel"][data-value="Maya"]');
  await field.fill('120.25');
  assert.ok(await submit.isDisabled());
  assert.equal(await notice.innerText(),'Wager ₱3,000.00 more to withdraw.');
  await fits('withdraw');
  await openList();
  assert.deepEqual(await $('.wr-active h3').allTextContents(), ['Manual Adjustment','Bonus','Deposit']);
  assert.deepEqual(await $('.wr-active .wr-status').allTextContents(), ['In Progress','Not Started','Not Started']);
  await checkTotals('₱1,000.00','₱4,000.00');
  assert.ok(!await history.evaluate(el=>el.open));
  await fits('active');
  const totals = await summary.innerText();
  await click('.wr-history summary');
  assert.equal(await $('.wr-past .wr-card:visible').count(),2);
  for (const type of ['Bonus','Deposit','Manual Adjustment']) {
    await filter(type);
    assert.equal(await summary.innerText(),totals);
    assert.deepEqual(await $('.wr-active h3').allTextContents(),[type]);
    assert.deepEqual(await $('.wr-past h3').allTextContents(),type==='Manual Adjustment'?[]:[type]);
  }
  await filter('all');
  assert.equal(await $('.wr-card [data-copy], .wr-card [role=progressbar]').count(),0);
  for (const card of await $('.wr-card').all()) {
    assert.equal(await card.locator('h3, time, .wr-status, .wr-value strong, .wr-multiplier').count(),5);
    assert.doesNotMatch(await card.innerText(), /Remaining|Required|Order ID|Wagered|%/);
  }
  await click('.wr-history summary');
  assert.equal(await $('.wr-past .wr-card:visible').count(),0);
  await back();
  assert.equal(await field.inputValue(),'120.25');
  assert.equal(await $('.wallet-channel[aria-pressed="true"]').getAttribute('data-value'),'Maya');
  assert.ok(await submit.isDisabled());
  await click(deposit);
  assert.ok(await link.isVisible());
  assert.equal(await notice.count(),0);
  await field.fill('20');
  assert.ok(await submit.isEnabled());
  await openList();
  await back(deposit);
  assert.equal(await field.inputValue(),'20');
  assert.equal(await $('.wallet-channel[aria-pressed="true"]').getAttribute('data-value'),'Maya');
  await click(withdraw);
  await openList();
  await page.goBack();
  await link.waitFor();
  console.log('✓ Wallet, filter, history, compact cards and navigation');

  for (const [mode,balance,due] of [
    ['active','2,840.50','3,000.00'],['partial','150.00','450.00'],['complete','150.00',null],
    ['cleared','0.00',null],['redeposit','100.00','100.00'],['threshold','10.00','450.00'],
    ['unsettled','9.99','450.00'],['low','9.99',null],
  ]) {
    await visit('wagering='+mode);
    assert.equal(await $('.wallet-balance > strong').innerText(),'₱'+balance);
    assert.equal(await $('.wallet-available, .wallet-help, #wallet-limits').count(),0);
    assert.equal(await link.innerText(),'Wagering Requirements');
    assert.deepEqual(await notice.allInnerTexts(),due?['Wager ₱'+due+' more to withdraw.']:[]);
    await field.fill('1.00');
    assert.equal(await submit.isDisabled(),!!due || mode==='cleared');
    await openList();
    assert.equal(await $('.wr-cleared').isVisible(),!due);
    assert.equal(await history.evaluate(el=>el.open),!due);
    if (mode==='partial') {
      await checkTotals('₱150.00','₱600.00');
      assert.equal(await $('.wr-summary .wr-track').getAttribute('aria-valuenow'),'25');
      await filter('Deposit');
      assert.ok(await $('.wr-active .wr-empty').isVisible());
      await click('.wr-history summary');
      assert.equal(await $('.wr-past .wr-status').innerText(),'Completed');
    }
    if (mode==='complete') {
      assert.deepEqual(await $('.wr-past .wr-status').allInnerTexts(),['Completed','Completed']);
      await back();
      await field.fill('151');
      assert.ok(await submit.isDisabled());
      await field.fill('100');
      assert.ok(await submit.isEnabled());
      await submit.click();
      await page.getByText('Under review',{exact:true}).waitFor();
      await click('.sheet-head .sbet-back');
      assert.ok(await link.isVisible());
      await click(deposit);
      await click(withdraw);
      await field.fill('51');
      assert.ok(await submit.isDisabled());
      assert.match(await $('.ac-validation').innerText(), /₱100.00 is reserved/);
      await field.fill('50');
      assert.ok(await submit.isEnabled());
    }
    if (mode==='cleared') {
      await fits('cleared');
      assert.equal(await $('[data-status="Cancelled"] .wr-status').innerText(),'Cancelled');
      await back();
      await click(deposit);
      await field.fill('100');
      await submit.click();
      await page.getByText('Transaction details',{exact:true}).waitFor();
      await click('.sheet-head .sbet-back');
      await click(withdraw);
      await openList();
      await checkTotals('₱0.00','₱100.00');
      assert.match(await $('.wr-active .wr-value').innerText(),/₱100.00.*× 1/s);
      assert.equal(await $('.wr-past [data-status="Cancelled"]').count(),1);
    }
    console.log('✓',mode);
  }
  await visit('wagering=partial&personal=wagering');
  await back();
  await visit('wagering=unsettled&preview=1');
  await click('[data-action="ac-sports-lost"]');
  await click('.sheet-head [data-action="close"]');
  await click('.wallet-trigger');
  await click(withdraw);
  await openList();
  assert.equal(await $('[data-status="Cancelled"] .wr-status').innerText(),'Cancelled');
  await visit('preview=1');
  await click('[data-action="ac-scenario"][data-value="unverified"]');
  await click('.sheet-head [data-action="close"]');
  await click('.wallet-trigger');
  await field.waitFor();
  assert.doesNotMatch(await $('#overlay').innerText(),/verification|KYC/i);
  await fits('review-deposit');
  await click(withdraw);
  assert.equal(await $('.wallet-channel:visible').count(),3);
  assert.equal(await $('[data-action=ac-amount]:visible').count(),6);
  await field.fill('125.50');
  assert.ok(await submit.isDisabled());
  assert.match(await notice.innerText(), /KYC under review/);
  assert.ok(await $('.wallet-withdraw-notice + [data-action=ac-submit]').isVisible());
  await fits('review-withdraw');
  await openList();
  await back();
  await click(deposit);
  await field.fill('20');
  await submit.click();
  await page.getByText('Transaction details',{exact:true}).waitFor();
  await page.getByText('Completed',{exact:true}).waitFor();
  assert.deepEqual(errors,[]);
  console.log('✓ Direct fallback, settlement, KYC. No browser errors.');
}
(async () => {
  const browser = await chromium.launch({channel:'chrome'});
  try { await check(browser); } finally { await browser.close(); }
})().catch(error => {console.error(error); process.exitCode=1;});
