// Run node serve.mjs 4752 first. This script opens an isolated Chrome profile.
// Override the base URL with SBET_URL or save mobile screenshots with SBET_SHOTS.
const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium} = require(require.resolve('playwright', {paths:[
  process.cwd(), path.join(process.env.HOME, '.cache/codex-runtimes/codex-primary-runtime/dependencies/node'),
]}));
const base = process.env.SBET_URL || 'http://127.0.0.1:4752/';
const shots = process.env.SBET_SHOTS;

async function run(browser) {
  const context = await browser.newContext({
    viewport:{width:390,height:844}, isMobile:true, hasTouch:true, timezoneId:'Asia/Manila',
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror',error => errors.push(error.stack));
  page.setDefaultTimeout(6500);

  const find = css => page.locator(css);
  const text = (name,root = page) => root.getByText(name,{exact:true}).first().waitFor();
  const button = (name,root = page) => root.getByRole('button',{name,exact:true}).click();
  const action = (name,value) => find('[data-action="' + name + '"]' +
    (value === undefined ? '' : '[data-value="' + value + '"]')).first();
  const click = (name,value) => action(name,value).click();
  const input = (name,value) => find('[name="' + name + '"]').fill(value);
  const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('sbet:affiliate:v1')));
  const overlay = find('#overlay');
  const closed = () => overlay.waitFor({state:'hidden'});
  const heading = name => page.getByRole('heading',{name,exact:true}).first().waitFor();
  async function visit(agent,target = 'commission') {
    await page.goto(base + '?scenario=affiliate-' + agent + '&affiliate=' + target + '&preview=link');
    await find('#brand-loading').waitFor({state:'hidden'});
    await find('#content .aff-finance').waitFor();
  }
  async function fit(key) {
    await page.waitForTimeout(220); // Let chevrons and modal transitions settle.
    for (const [width,height] of [[320,640],[360,760],[390,844],[430,920]]) {
      await page.setViewportSize({width,height});
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const overflow = await page.evaluate(() => [...document.querySelectorAll('#content,#content *,#overlay,#overlay *')]
        .filter(el => el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 2 &&
          !el.matches('.sr-only,input,select,.tx-order code'))
        .map(el => [el.className, el.scrollWidth, el.clientWidth, el.innerText?.slice(0,45)]));
      assert.deepEqual(overflow, [],key + ' at ' + width + 'px ' + JSON.stringify(overflow));
      const wrappedAmounts = await page.evaluate(() => [...document.querySelectorAll(
        '.af-row dd,.af-metric dd,.aff-total,.aff-label strong,.tx-commission dd'
      )].filter(el => el.textContent.includes('₱') &&
        el.offsetHeight > parseFloat(getComputedStyle(el).lineHeight) * 1.5).map(el => el.textContent));
      assert.deepEqual(wrappedAmounts, [],key + ' wraps amounts at ' + width + 'px');
      if (shots && [320,390].includes(width)) await page.screenshot({path:path.join(shots,key + '-' + width + '.png')});
    }
    await page.setViewportSize({width:390,height:844});
  }
  async function setPassword(password) {
    await button('Send code');
    await input('code','123455');
    await button('Verify');
    await text('Incorrect code. Try again.');
    await input('code','123456');
    await button('Verify');
    await input('password',password);
    await input('confirm',password + '9');
    await button('Save');
    await text('Passwords don’t match.');
    await input('confirm',password);
    await button('Save');
  }
  const paymentCount = async id => (await read()).postings.filter(p => p.statementId === id).length;
  async function pay(id,password) {
    await input('walletPin',password);
    // A second synchronous submit must not queue another payment.
    await find('.aff-pin').evaluate(form => { form.requestSubmit(); form.requestSubmit(); });
    await find('.aff-processing').waitFor();
    await heading('Payment Successful');
    assert.equal(await paymentCount(id),2);
    const db = await read();
    assert.equal(db.statements.find(bill => bill.id === id).status,'Paid');
    const [debit,credit] = db.postings.filter(entry => entry.statementId === id);
    assert.equal(debit.amount,-credit.amount);
    assert.equal(debit.after,debit.before + debit.amount);
    assert.equal(credit.after,credit.before + credit.amount);
    assert.equal(db.users[debit.owner].balance,debit.after);
    assert.equal(db.users[credit.owner].balance,credit.after);
    assert.ok(db.messages.some(message => message.owner === credit.owner &&
      message.title === 'Commission received' && message.action.params.id === id));
    await click('aff-transaction',id);
    await heading('Transactions');
    const linked = find('.tx-record[aria-current=true]');
    await text('Commission Paid',linked);
    await text(id,linked);
    await text('Balance before',linked);
    await text('Balance after',linked);
    await text(credit.owner,linked.locator('.tx-commission'));
    await fit('paid');
    await click('aff-statement',id);
    await heading('Statement Details');
    assert.equal(await action('aff-pay').count(),0);
  }

  try {
    await visit('a','reports');
    await heading('Reports');
    await find('.aff-fold summary').first().click();
    await text('Handling Fee');
    await fit('reports');
    for (const tab of ['direct','subs','links','overview']) {
      await click('aff-scope',tab);
      if (tab === 'overview') continue;
      await find('.aff-groups summary').first().click();
      await text('Handling Fee',find('.aff-groups'));
      if (tab === 'subs') {
        assert.equal(await find('.aff-groups details').count(),2);
        assert.doesNotMatch(await find('.aff-groups').innerText(),/Carlo|SB-74/);
      }
      await fit('report-' + tab);
    }
    for (const label of ['Today','Yesterday','Last 7 Days','This Month','Last Month']) {
      await find('.aff-range').click();
      await click('aff-period',label);
      await closed();
      await text(label,find('.aff-range'));
    }
    await text('₱4,000.00',find('.aff-overview'));
    await text('₱10,000.00',find('.aff-overview'));
    await find('.aff-range').click();
    await click('aff-period','Custom');
    await input('from','2026-01-02');
    await input('to','2026-01-01');
    await click('aff-range-apply');
    await text('End date must be on or after the start date.');
    await fit('custom-range');
    const db = await read();
    const bill = (id, amount) => db.statements.find(entry => entry.agent === id && entry.amount === amount && entry.status !== 'Estimated');
    const example = bill('A',400);
    await input('from',example.month + '-01');
    await input('to',example.month + '-28');
    await click('aff-range-apply');
    await closed();
    await text('₱400.00',find('.aff-overview'));
    await text('₱1,000.00',find('.aff-overview'));
    console.log('PASS report categories, dates, handling fee, monthly estimate, ₱400 example');

    await visit('a');
    await fit('my-commission');
    await click('aff-statement',bill('A',2800).id);
    await text('-₱200.00');
    await fit('statement');
    await button('Back');
    await click('aff-statement',bill('A',16000).id);
    await text('₱40,000.00');
    await text('₱16,000.00');
    await button('Back');
    await click('aff-tab','payments');
    const due = agent => db.statements.find(s => s.agent === agent && s.status === 'Pending Payment');
    const b = due('B'), c = due('C'), d = due('D');
    await fit('sub-payments');
    await click('aff-pay',d.id);
    await heading('Insufficient Balance');
    await text('Shortfall');
    await fit('insufficient');
    await button('Deposit',overlay);
    await find('#wallet-amount').waitFor();
    await button('Close',overlay);
    await closed();
    assert.equal(await paymentCount(d.id),0);
    assert.equal((await read()).statements.find(s => s.id === d.id).status,'Pending Payment');
    await find('.aff-filter-button').click();
    await find('[name=month]').selectOption(b.month);
    await find('[name=agent]').selectOption('B');
    await find('[name=status]').selectOption('Pending Payment');
    await fit('statement-filters');
    await click('aff-apply');
    await closed();
    assert.equal(await find('.aff-bill').count(),1);
    await click('aff-statement',b.id);
    await heading('Statement Details');
    await button('Back');
    await heading('Commission');
    assert.equal(await find('.aff-bill').count(),1);
    await click('aff-pay',b.id);
    await text('Balance After Payment');
    await fit('confirm');
    await click('aff-confirm',b.id);
    await input('walletPin','111111');
    await button('Pay Commission',overlay);
    await text('Incorrect wallet password. Try again.');
    await fit('retry');
    assert.equal(await paymentCount(b.id),0);
    await click('aff-security');
    await heading('Change Wallet Password');
    await setPassword('012345');
    await heading('Commission');
    await click('aff-pay',b.id);
    await click('aff-confirm',b.id);
    await input('walletPin','123456');
    await button('Pay Commission',overlay);
    await text('Incorrect wallet password. Try again.');
    await pay(b.id,'012345');
    console.log('PASS loss carryover, negative personal net, filters, insufficient cash, PIN reset, A→B payment and transaction');

    await visit('b');
    await find('.header-inbox').click();
    await heading('Inbox');
    const notice = find('.inbox-row').filter({hasText:'Commission received'}).first();
    await notice.locator('.inbox-toggle').click();
    await notice.locator('.inbox-action').click();
    await heading('Statement Details');
    await text(b.id);
    await visit('b');
    await button('Contact Agent');
    await heading('My Agent');
    await text('Alonzo',overlay);
    await button('Close',overlay);
    await closed();
    await click('aff-statement',b.id);
    await click('aff-transaction',b.id);
    await heading('Transactions');
    await text('Commission Received',find('.tx-record[aria-current=true]'));
    await find('[data-filter=label] summary').click();
    await find('[data-option="Commission Received"]').click();
    await text(b.id,find('.tx-record').first());
    await fit('received');
    await visit('b');
    await click('open','af-demo');
    await click('af-unset');
    await closed();
    await click('aff-tab','payments');
    await click('aff-pay',c.id);
    await click('aff-confirm',c.id);
    await button('Set Up Password',overlay);
    await heading('Set Up Wallet Password');
    await setPassword('876543');
    await heading('Commission');
    await click('aff-pay',c.id);
    await click('aff-confirm',c.id);
    await pay(c.id,'876543');
    await visit('c');
    await click('aff-statement',c.id);
    await click('aff-transaction',c.id);
    await heading('Transactions');
    await text('Commission Received',find('.tx-record[aria-current=true]'));
    await text('B',find('.tx-record[aria-current=true]'));
    await visit('a');
    await click('aff-tab','payments');
    assert.equal(await action('aff-pay',b.id).count(),0);
    await click('aff-statement',b.id);
    await click('aff-transaction',b.id);
    await heading('Transactions');
    await text('Commission Paid',find('.tx-record[aria-current=true]'));
    assert.equal(await paymentCount(b.id),2);
    await visit('a');
    await click('open','af-demo');
    await click('af-release',bill('A',4000).id);
    await closed();
    const final = await read();
    for (const [id, net] of [['A',1000],['B',1000],['C',2000]]) {
      assert.equal(final.users[id].balance, db.users[id].balance + net);
    }
    await page.goto(base + '?scenario=affiliate-a&affiliate=statement&afId=' + c.id);
    await find('#brand-loading').waitFor({state:'hidden'});
    await text('Statement unavailable');
    assert.equal(await action('aff-pay').count(),0);
    assert.deepEqual(errors,[]);
    console.log('PASS PIN setup, B→C payment, Inbox, duplicate prevention, platform payout, three final balances, privacy and 320/360/390/430px layouts');
  } catch (error) {
    console.error(page.url(),errors, (await find('body').innerText()).slice(0,1600));
    if (shots) await page.screenshot({path:path.join(shots,'error.png')});
    throw error;
  } finally {
    await context.close();
  }
}

(async () => {
  const browser = await chromium.launch({channel:'chrome',headless:true});
  try { await run(browser); } finally { await browser.close(); }
})().catch(error => {console.error(error); process.exitCode = 1;});
