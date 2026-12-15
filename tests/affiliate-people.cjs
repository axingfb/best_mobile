const {chromium}=require(require.resolve('playwright',{paths:[process.cwd(),process.env.HOME+'/.cache/codex-runtimes/codex-primary-runtime/dependencies/node']}));
const assert = require('node:assert/strict');
const base = (process.env.SBET_URL || 'http://127.0.0.1:4752/')+'?scenario=affiliate-';
const shots = process.env.SBET_SHOTS;
const sizes=[[320,670],[360,760],[390,844],[430,920]];
async function run(){
 const browser = await chromium.launch({channel:'chrome',headless:true});
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
 const page=await context.newPage(), errors=[];
 page.setDefaultTimeout(4200);
 page.on('pageerror',e=>{errors.push(e.message);console.log('pageerror',e.stack)});
 page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.log('console error',m.text())}});
 page.on('response',r=>{if(r.status()>=400)console.log(r.status(),r.url())});
 const at=sel=>page.locator(sel).first();
 const wait=async (ms=90)=>page.waitForTimeout(ms);
 const text=async selector=>at(selector).innerText();
 const find=async value=>page.getByText(value,{exact:true}).first().waitFor();
 const button=(name)=>page.getByRole('button',{name,exact:true}).first();
 const click=async name=>{await button(name).click();await wait()};
 const enter=async (name,value)=>at('[name="'+name+'"]').fill(value);
 const select=async (name,value)=>at('[name="'+name+'"]').selectOption(value);
 const check=async (name,value)=>at('[name="'+name+'"][value="'+value+'"]').check();
 const goto=async (user,pageName='overview',params='')=>{
   await page.goto(base+user+'&affiliate='+pageName+params);
   await at('#brand-loading').waitFor({state:'hidden'});await wait();
   await at('#content .af-page').waitFor();
   console.log('Opened',user,pageName,params);
 };
 const fit=async (key,all=true)=>{
   for(const [width,height] of all?sizes:[[390,844]]) {
     await page.setViewportSize({width,height});await wait(40);
     const result=await page.evaluate(()=>{
       const visible = Array.from(document.querySelectorAll('#content .af-page,#overlay .af-page,.af-page *')).filter(el=>el.clientWidth>0&&!el.classList.contains('sr-only') && el.scrollWidth>el.clientWidth+2 && !el.closest('.afp-banner,.af-quick'));
       return visible.map(el=>[el.className,el.scrollWidth,el.clientWidth,el.textContent.slice(0,35)]);
     });
     assert.deepEqual(result,[],key+' overflow at '+width);
     if(shots && (width===390||width===320))await page.screenshot({path:shots+'/afp-'+key+'-'+width+'.png'});
   }
   await page.setViewportSize({width:390,height:844});await wait(55);
 };
 const submit=async ()=>{await click('Submit Application');await page.waitForSelector('#afp-application',{state:'hidden'});};
 const apply=async ()=>{
    await select('method','Telegram');await enter('account','@demo_user');await check('channels','Social Media');await check('channels','Community');
    await select('referrals','11–50');await enter('url','bad.link');await click('Submit Application');
    await find('Enter a valid link starting with https:// or http://.');
    await enter('url','https://user.example/');await enter('notes','Testing a referral application');
    await submit();
 };
 try {
   if(!process.argv[2]||process.argv[2]==='apps'){
     await goto('basic');await fit('intro');await click('Apply Now');await fit('kyc');await click('Verify Identity');
     await at('.kyc-form').waitFor();await at('.sbet-back').click();await button('Apply Now').waitFor();
     await goto('member');await click('Apply Now');await fit('application');await click('Submit Application');
     await find('Choose a contact method.');await find('Enter your contact account.');await fit('invalid');await apply();
     await find('Pending Platform Review');await fit('pending-platform');assert(!(await text('main')).includes('Agent review'));
     await goto('rejected');await fit('rejected');await click('Reapply');assert.equal(await at('[name=account]').inputValue(),'@maya_team');
     await submit(); await find('Pending Agent Review');await fit('pending-agent');
     await goto('suspended');await fit('suspended');await click('Contact Support');await at('[role=dialog]').waitFor();
     console.log('Application checks passed');
   }
   if(!process.argv[2]||process.argv[2]==='members'){
     await goto('a','members');await fit('members');
     assert(!(await text('#content')).includes('SB-7401'));
     await click('Filters');await fit('filters');await enter('from','2026-05-01');await enter('to','2026-04-01');await click('Apply');
     await find('The end date must be on or after the start date.');await click('Reset');
     await check('valid','yes');await check('deposit','yes');await check('active','no');await click('Apply');
     await at('#afp-list').waitFor();assert((await text('#afp-list')).includes('SB-7151'));
     await click('Filters (3)');await click('Reset');await click('Apply');await click('Filters');
     await page.locator('select[name="link"]').selectOption({label:'Facebook'});await click('Apply');
     assert((await text('#afp-list')).includes('Facebook'));assert(!(await text('#afp-list')).includes('Telegram'));
     await click('Filters (1)');await click('Reset');await click('Apply');
     await at('#afp-search').fill('7151');await wait();assert.equal(await page.locator('.afp-person').count(),1);
     await at('.afp-person').click();await fit('detail');await click('Invite as Agent');await fit('invite');await click('Send Invite');
     await find('Invitation sent');assert.equal(await button('Invite as Agent').count(),0);await click('Back');
     assert.equal(await at('#afp-search').inputValue(),'7151');
     await goto('direct');await fit('invited');await click('Decline');await find('Apply Now');
     await goto('a','member','&afId=SB-7151');await click('Invite as Agent');await click('Send Invite');await find('Invitation sent');
     await goto('direct');await click('Accept');await apply();await find('Pending Agent Review');
     await goto('a','members');await at('#afp-search').fill('7151');await at('.afp-person').click();await click('View Application');
     await click('Approve');await fit('approve');await enter('rate','41');await find('Enter a rate from 0% to 40%.');await enter('rate','40');await click('Confirm Approval');
     await find('Pending Platform Review');await fit('approved');await goto('direct');await find('Pending Platform Review');await find('Proposed rate 40%');
     console.log('Member checks passed');
   }
   if(!process.argv[2]||process.argv[2]==='agents'){
     await goto('a','agents');await fit('agents');assert(!(await text('#content')).includes('Carlo'));
     await at('[data-action=afp-agent][data-value=B]').click();await fit('agent');
     assert(!(await text('#content')).includes('Carlo'));await click('Change Rate');await fit('rate');await enter('rate','19');
     await find('Enter a rate from 20% to 40%.');await fit('rate-error');await enter('rate','40');await click('Confirm Change');await find('Scheduled');await fit('scheduled');
     await click('Back');await at('[data-value=applications]').click();await fit('apps');
     await at('[data-action=afp-review][data-value="SB-7153"]').click();await fit('review');
     await click('Reject');await click('Confirm Rejection');await find('Enter a reason for rejection.');await fit('reject');
     await enter('reason','Incorrect details');await click('Confirm Rejection');await find('Rejected');
     await goto('pending');await find('Rejected');await find('Incorrect details');
     await goto('a','agent','&afId=C');await find('This record is unavailable.');
     await goto('a','member','&afId=SB-7401');await find('This record is unavailable.');
     console.log('Agent checks passed');
   }
   assert.deepEqual(errors,[]);
 }catch(e){
   console.log('URL',page.url());console.log((await page.locator('body').innerText()).slice(0,1400));
   if(shots)await page.screenshot({path:shots+'/afp-error.png'});console.error(e);process.exitCode=1;
 } finally {await browser.close()}
}
run();
