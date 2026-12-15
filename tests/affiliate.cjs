// Run against the local preview in an isolated, disposable Chrome context.
const assert = require('node:assert/strict');
const {chromium} = require(require.resolve('playwright',{paths:[
  process.cwd(),process.env.HOME + '/.cache/codex-runtimes/codex-primary-runtime/dependencies/node',
]}));
const base = process.env.SBET_URL || 'http://127.0.0.1:4752/';
const shots = process.env.SBET_SHOTS;
async function checks(browser) {
  const context = await browser.newContext({viewport:{width:390,height:844},timezoneId:'Asia/Manila',hasTouch:true,isMobile:true,
    permissions:['clipboard-read','clipboard-write']});
  // Exercise the fallback share sheet without opening an external share target.
  await context.addInitScript(() => Object.defineProperty(navigator,'share',{value:undefined}));
  const page = await context.newPage();
  const warnings = [];
  page.on('pageerror',e => { warnings.push(e.message); console.error(e); });
  page.on('console',m=>{if(m.type()==='error') console.error(m.text());});
  page.setDefaultTimeout(5500);
  const $ = query => page.locator(query);
  const action = (name,value) => $('button[data-action="'+name+'"]'+(value == null?'':'[data-value="'+value+'"]')).first();
  const click = async (name,value) => action(name,value).click();
  const db = () => page.evaluate(() => JSON.parse(localStorage.getItem('sbet:affiliate:v1')));
  const close = async () => $('#overlay').waitFor({state:'hidden'});
  async function visit(scenario='affiliate-a',target='overview') {
    await page.goto(base + '?scenario='+scenario+'&affiliate='+target+'&preview=link');
    await $('#brand-loading').waitFor({state:'hidden'});
    await $('#content .af-page').waitFor();
  }
  const shot = async (label) => {
    if (shots) await page.screenshot({path:shots+'/'+label+'.png'});
  };
  async function fit(label) {
    for(const width of [320,360,390,430]){
      await page.setViewportSize({width,height:width===320?660:width===430?932:844});
      await page.waitForTimeout(240);
      const bad = await page.evaluate(() => [...document.querySelectorAll('.af-page, .af-page *')].filter(node=>{
        const r = node.getBoundingClientRect();
        return !node.matches('.afp-banner img') && r.width && (r.left < -1 || r.right > innerWidth+1);
      }).map(node => [node.className,node.textContent.slice(0,50)]));
      assert.deepEqual(bad,[], label+' overflow at '+width+' '+JSON.stringify(bad));
      await shot(label+'-'+width);
    }
    await page.setViewportSize({width:390,height:844});
  }
  const demo = async () => {await click('open','af-demo'); await $('.af-demo').waitFor();};
  const swap = async (id) => {await demo(); await click('af-switch','affiliate-'+id);await close();await page.waitForTimeout(150)};
  const back = async () => {await click('back');await page.waitForTimeout(250)};
  const apply = async () => {
    await $('select[name=method]').selectOption('Telegram');
    await $('input[name=account]').fill('@luz');
    await $('input[value=Community]').check();
    await $('select[name=referrals]').selectOption({index:2});
    await $('#afp-application button[type=submit]').click();
    await $('#afp-application').waitFor({state:'hidden'});
  };
  try {
    await visit();
    await fit('overview');
    await click('af-agent-id');
    assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),'A');
    await click('open','af-rules'); await click('close');await close();
    await click('af-period','Yesterday');await click('af-period','Today');
    await click('af-chart');
    await $('.af-select').selectOption('net');
    await click('af-point','3');
    assert.equal(await action('af-point','3').getAttribute('aria-pressed'),'true');
    await shot('trend');
    await click('af-go','af-links');
    await fit('links');
    await click('af-link-editor','');
    await $('input[name=linkName]').fill('YouTube');
    await $('#af-link-form button').click();await close();
    const link=(await db()).users.A.links.at(-1);
    assert.equal(link.name,'YouTube');
    await click('af-copy-code',link.code);
    assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),link.code);
    await click('af-copy-link',link.code);
    const url=await page.evaluate(()=>navigator.clipboard.readText());
    assert.equal(url,base+'?ref='+link.code);
    await click('af-share',link.code);
    await $('.sheet a[href*="facebook"]').waitFor();
    assert(decodeURIComponent(await $('.sheet a[href*="facebook"]').getAttribute('href')).includes(url));
    await click('close'); await close();
    await click('af-qr',link.code);await $('.invite-code-image').waitFor();
    assert((await $('.invite-code-image').getAttribute('alt')).includes(link.code));
    await shot('qr');
    await click('close');await close();
    await click('af-link-editor',link.code);
    await $('input[name=linkName]').fill('New Channel');
    await $('#af-link-form button').click();await close();
    await click('af-toggle',link.code);await click('af-disable',link.code);await close();
    const enabled=()=>page.evaluate(async code => (await import('/src/invite-identity.js')).isInviteCode(code),link.code);
    assert.equal(await enabled(),false);
    await click('af-toggle',link.code);
    assert.equal(await enabled(),true);
    await click('af-stats',link.code);
    assert.equal(await $('.aff-selected strong').innerText(),'New Channel');
    await back();
    assert.equal(await action('af-expand',link.code).getAttribute('aria-expanded'),'true');
    console.log('Overview, trend, links, clipboard, QR, share, statistics and Back passed');
    await back();
    await demo();await fit('sample');
    await click('af-release');await close();
    assert.equal((await db()).users.A.balance,9800.50);
    await swap('member');
    await $('.afp-banner').waitFor();await fit('intro');
    await click('afp-apply');await apply();
    await page.getByText('Pending Platform Review',{exact:true}).waitFor();
    await demo(); await click('af-platform','reject');await close();
    await click('afp-apply');assert.equal(await $('input[name=account]').inputValue(),'@luz');
    await apply();await demo();await click('af-platform','approve');await close();
    await $('.af-income').waitFor();
    const approved = (await db()).users['SB-7150'];
    assert.equal(approved.status,'Approved');assert.equal(approved.rate,40);
    assert.equal((await db()).members.filter(m=>m.parent==='SB-7150').length,7);
    console.log('Platform payment, sample switching, master approval, rejection, reapplication, migration passed');
    await swap('a');
    await click('af-go','af-members'); await click('afp-member','SB-7151');
    await click('afp-invite');await click('afp-send');await close();
    await swap('direct');
    await click('nav','inbox');
    await $('.inbox-list').waitFor();
    {
      await $('.inbox-toggle').filter({hasText:'Affiliate invitation'}).click();
      await page.getByRole('button',{name:'View Invitation'}).click();
    }
    await click('afp-respond','accept');await apply();
    await page.getByText('Pending Agent Review',{exact:true}).waitFor();
    await swap('a');
    await click('af-go','af-agents');await click('afp-tab','applications');
    await click('afp-review','SB-7151');await click('afp-approve');
    await $('#afp-rate input').fill('30'); await $('#afp-rate [type=submit]').click();
    await close();await swap('direct');
    await demo();await click('af-platform','approve');await close();
    await $('.af-income').waitFor();
    const changed=await db();
    assert.equal(changed.users['SB-7151'].rate,30);
    assert(changed.members.find(m=>m.id==='SB-7151').endedAt);
    assert.equal(changed.members.filter(m=>m.parent==='SB-7151').length,7);
    await click('open','af-contact');await $('#overlay').getByText('Alonzo',{exact:true}).waitFor();
    await click('close');await close();
    console.log('Invitation, Inbox, two-stage approval, sub-agent contact and member conversion passed');
    await page.goto(url);
    await $('#brand-loading').waitFor({state:'hidden'});
    await $('#auth-phone').fill('9052201180');
    await $('.auth-linked-code').waitFor();
    await $('[data-auth=send]').click();
    await $('#auth-code').fill('111111');
    await $('#auth-panel .auth-primary').click();
    await $('[data-auth=skip]').click();
    await close();
    await click('open','menu');
    await click('nav','affiliate');
    await $('.afp-banner').waitFor();
    const registration=(await db()).members.find(m=>m.code===link.code);
    assert.equal(registration.parent,'A');
    await click('afp-apply');await $('#sheet-title').waitFor();assert.match(await $('#sheet-title').innerText(),/Verification required/);
    await click('close');await close();
    await page.goto(base+'?scenario=invite-active&invite=home&preview=link');
    await $('#brand-loading').waitFor({state:'hidden'});
    await $('.invite-page').waitFor();
    await click('open','invite-qr');await $('.invite-code-image').waitFor();
    await click('close');await close();
    await click('open','menu');await action('nav','affiliate').waitFor();
    await $('.menu-row[data-value=rewards]').click(); await $('.reward-page').waitFor();
    await page.goBack();
    await click('page-preview');
    await click('invite-upgrade');
    await $('.af-income').waitFor();
    await $('.af-quick').getByText('SB2V8D4R',{exact:true}).waitFor();
    await click('nav','invite-history');
    await $('.invite-page').waitFor();
    await back();
    await demo();
    await click('open','preview');
    await click('invite-restore');
    await $('.invite-banner').waitFor();
    await visit();
    await click('open','menu');
    assert.equal(await action('nav','invite').count(),0);
    await click('close');await close();
    await click('open','wallet');await $('.wallet-balance').waitFor();
    await click('close');await close();
    console.log('Referral OTP, menu, KYC gate, Invite Friends, wallet, Rewards passed');
    assert.deepEqual(warnings,[]);
  } catch (err) {
    console.log(page.url(),(await page.locator('body').innerText()).slice(-1600));
    await shot('failure');
    throw err;
  }
}
(async()=>{const b=await chromium.launch({channel:'chrome',headless:true});try{await checks(b)}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
