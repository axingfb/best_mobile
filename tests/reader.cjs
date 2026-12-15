// Run after node serve.mjs 4173. SBET_URL can also point at a /best_mobile/ static build.
// No project files are edited. A disposable copy of serve.mjs is used for saving test Markdown.
const assert = require('node:assert/strict');
const {cp,copyFile,mkdtemp,readFile,rename,rm,writeFile} = require('node:fs/promises');
const {join} = require('node:path');
const {tmpdir} = require('node:os');
const {spawn} = require('node:child_process');
const {once} = require('node:events');
const {chromium} = require(require.resolve('playwright', {paths:[
  process.cwd(), process.env.HOME + '/.cache/codex-runtimes/codex-primary-runtime/dependencies/node',
]}));
const base = process.env.SBET_URL || 'http://127.0.0.1:4173/';
const published = process.env.SBET_PAGES === '1';
const pause = ms => new Promise(resolve => setTimeout(resolve,ms));
const box = async el => Object.values(await el.boundingBox()).map(Math.round);
const near = (actual, expected) => assert.ok(Math.abs(actual-expected)<2, actual + ' != ' + expected);
const scroll = el => el.evaluate(node => node.scrollTop);
const layout = async page => Promise.all(['#app','#header','#content','#dock','.wallet-trigger'].map(q => box(page.locator(q))));
const ready = async page => {
  await page.locator('#brand-loading').waitFor({state:'hidden'});
  await page.locator('.wallet-trigger').waitFor();
};

async function checkModes(page, requests) {
  const $ = q => page.locator(q);
  const variants = ['', '?readmode=1', '?readmode=invalid'];
  for (const suffix of variants) {
    await page.goto(base + suffix);
    await ready(page);
    assert.equal(await $('#reader').count(),0);
    assert.deepEqual(await layout(page), [[519,13,402,874],[519,13,402,56],[519,69,402,818],[544,811,352,64],[642,19,155,44]]);
    await $('#dock [data-value=casino]').click();
    await page.waitForURL(url=>url.searchParams.has('casino'));
    assert.equal(new URL(page.url()).searchParams.get('readmode'), new URL(base+suffix).searchParams.get('readmode'));
    await page.goBack();
    await pause(900);
    assert.equal(requests.length,0);
  }
  await page.setViewportSize({width:390,height:844});
  await pause(120);
  assert.deepEqual((await layout(page)).slice(0,4), [[0,0,390,844],[0,0,390,56],[0,56,390,788],[19,768,352,64]]);
  console.log('Default, 1 and invalid modes match baseline, zero reader resources requested');

  await page.goto(base+'?readmode=2&casino=lobby');
  await ready(page);
  await $('#dock [data-value=casino][aria-current=page]').waitFor();
  for (const [width,height] of [[1920,1080],[1440,900],[1366,768]]) {
    await page.setViewportSize({width,height});
    await page.waitForFunction(() => document.body.offsetHeight === innerHeight);
    await $('#reader .outline').waitFor();
    const [x,y,w,h] = await box($('#app'));
    const [left,,right] = await box($('#reader'));
    assert.ok(left >= 450 && left <= 500);
    near(left+right,width);
    near(x*2+w,left);
    near(y*2+h,height);
    assert.equal(w,402);
    assert.equal(h,Math.min(874,height));
    const [tocX,,tocWidth] = await box($('#reader .outline'));
    const [textX] = await box($('#reader article'));
    assert.ok(tocX >= left && tocX + tocWidth <= textX, 'Outline belongs between the prototype and the text');
    assert.ok((await box($('#reader article')))[2] <= 960);
    assert.equal(await $('#reader .outline-items button').count(),await $('#reader :is(h2,h3)').count());
  }
  await $('#dock [data-value=promos]').click();
  await page.waitForURL('**promos=all');
  assert.match(await $('.promotion-card').first().getAttribute('href'),/readmode=2/);
  await page.goBack();
  await page.waitForURL('**casino=lobby');
  await page.goForward();
  await page.waitForURL('**promos=all');
  await page.reload();
  await ready(page);
  await $('#reader article h1').waitFor();
  assert.equal(new URL(page.url()).searchParams.get('readmode'),'2');
  const last = requests.filter(url=>url.endsWith('/REQUIREMENTS.md')).length;
  await pause(1800);
  const count = requests.filter(url=>url.endsWith('/REQUIREMENTS.md')).length;
  if (published) {
    assert.equal(last,count);
    assert.ok(requests.every(url => url.startsWith(base+'releases/')));
  } else assert.ok(count > last);
  console.log('Desktop sizes, history, refresh, local vs release requests passed');

  await $('.logo-button').first().click();
  const doc = $('#reader .page'), content = $('#content');
  const nav = $('#reader .outline-items button');
  const chapters = $('#reader .outline-items > button');
  const visibleSubs = $('#reader .outline-items .sub:visible');
  assert.equal(await chapters.count(),await $('#reader article h2').count());
  assert.equal(await visibleSubs.count(),0);
  await chapters.first().press('Enter');
  assert.equal(await chapters.first().getAttribute('aria-expanded'),'true');
  assert.equal(await visibleSubs.count(),await $('#reader .outline-items > div').first().locator('button').count());
  await visibleSubs.first().click();
  assert.equal(await visibleSubs.first().getAttribute('aria-current'),'location');
  near((await box($('#reader article h3').first()))[1], (await box(doc))[1] + 32);
  const subsectionTop = await scroll(doc);
  await chapters.first().press('Space');
  assert.equal(await visibleSubs.count(),0);
  assert.equal(await chapters.first().getAttribute('aria-current'),'location');
  near(await scroll(doc),subsectionTop);
  await doc.evaluate(el => el.scrollTop = 0);
  console.log('Outline defaults to chapters, expands with keyboard and preserves the reading position when collapsed');
  const wheel = async (target,dy) => {
    await target.hover({position:{x:60,y:110}});
    await page.mouse.wheel(0,dy);
    await pause(260);
  };
  await wheel(content,225);
  const y = await scroll(content);
  assert.ok(y>100);
  assert.equal(await $('#dock').getAttribute('data-compact'),'true');
  await wheel(doc,880);
  assert.ok(await scroll(doc)>500);
  assert.equal(await scroll(content),y);
  assert.equal(await $('#dock').getAttribute('data-compact'),'true');
  assert.notEqual(await nav.first().getAttribute('aria-current'),'location');
  const pos = await scroll(doc);
  await $('.wallet-trigger').click();
  await $('#wallet-amount').fill('220');
  assert.equal(await scroll(doc),pos);
  await chapters.nth(2).click();
  await nav.nth(16).click();
  assert.equal(await nav.nth(16).getAttribute('aria-current'),'location');
  assert.equal(new URL(page.url()).hash,'');
  assert.equal(await $('#wallet-amount').inputValue(),'220');
  await page.keyboard.press('Escape');
  assert.ok(await $('#wallet-amount').isVisible());
  await wheel(doc,280);
  assert.notEqual(await scroll(doc),pos);
  const pos2 = await scroll(doc);
  await $('#overlay button[data-action=close]').click();
  await $('#overlay').waitFor({state:'hidden'});
  assert.equal(await scroll(doc),pos2);
  near(await scroll(content),y);
  await $('#dock [data-value=menu]').click();
  await $('.drawer').waitFor();
  await wheel(doc,330);
  assert.ok(await scroll(doc)>pos2);
  await $('[data-action=menu-chat]').click();
  await $('.support-dialog').waitFor();
  await chapters.nth(1).click();
  assert.equal(await chapters.nth(2).getAttribute('aria-expanded'),'true');
  await nav.nth(12).click();
  assert.ok(await $('.support-dialog').isVisible());
  await page.goBack();
  await $('#overlay').waitFor({state:'hidden'});
  const beforeGame = await scroll(doc);
  await $('.game-card[data-value="duel-le-bandit"]').first().click();
  await $('.gd-toggle').click();
  assert.equal(await scroll(doc),beforeGame);
  await $('[data-action=gd-launch][data-value=fun]').click();
  await $('.game-session[data-fullscreen=true]').waitFor();
  await chapters.first().click();
  await nav.nth(7).click();
  await $('.gs-tools-trigger').waitFor();
  assert.equal((await box($('#app')))[2],402);
  assert.ok(await doc.isVisible());
  assert.ok(!await $('#header').isVisible());
  await page.keyboard.press('Escape');
  assert.ok(await $('.game-session').isVisible());
  await page.goBack();
  await $('.gd-toggle').waitFor();
  assert.equal(await nav.nth(7).getAttribute('aria-current'),'location');
  console.log('Independent scroll, dock, Wallet, Menu, Support, detail and fullscreen passed');

  await page.setViewportSize({width:1024,height:768});
  await $('#reader .outline-toggle').click();
  await chapters.nth(1).click();
  assert.ok(!await nav.nth(9).isVisible());
  await chapters.nth(1).click();
  assert.ok(await nav.nth(9).isVisible());
  await nav.nth(9).click();
  assert.ok(!await $('#reader .outline').isVisible());
  await $('.wallet-trigger').click();
  await $('#wallet-amount').fill('195');
  await page.setViewportSize({width:390,height:844});
  await $('[data-view=document]').click();
  await wheel(doc,420);
  const beforeToggle = await scroll(doc);
  await $('[data-view=prototype]').click();
  assert.equal(await $('#wallet-amount').inputValue(),'195');
  await $('[data-view=document]').click();
  near(await scroll(doc),beforeToggle);
  await page.setViewportSize({width:320,height:700});
  assert.ok(await doc.evaluate(el=>el.clientWidth===el.scrollWidth));
  await $('#reader .outline-toggle').click();
  await chapters.last().click();
  assert.ok(await $('#reader .outline').isVisible());
  assert.ok(await $('#reader .outline').evaluate(el=>el.clientWidth===el.scrollWidth));
  await nav.last().click();
  assert.ok(!await $('#reader .outline').isVisible());
  assert.equal(await nav.last().getAttribute('aria-current'),'location');
  console.log('Collapsible outline and mobile view state passed');
}

async function checkUpdates(page) {
  // Serve a copy so a failed assertion can never leave test prose in the real file.
  const dir = await mkdtemp(join(tmpdir(),'sbet-reader-'));
  const file = join(dir,'REQUIREMENTS.md');
  let service;
  try {
    for (const name of ['serve.mjs','src','styles','assets','index.html','REQUIREMENTS.md']) {
      await cp(name,join(dir,name),{recursive:true});
    }
    const socket = require('node:net').createServer().listen(0,'127.0.0.1');
    await once(socket,'listening');
    const {port}=socket.address();
    await new Promise(done=>socket.close(done));
    service = spawn(process.execPath,['serve.mjs',String(port)],{cwd:dir});
    await once(service.stdout,'data');
    const url = 'http://127.0.0.1:'+port+'/';
    const $ = q => page.locator(q);
    const source = await readFile(file,'utf8');
    const doc = $('#reader .page');
    await page.setViewportSize({width:1440,height:900});
    await page.goto(url+'?readmode=2&casino=lobby');
    await ready(page);
    await $('#content').evaluate(el=>el.scrollTop=260);
    await pause(200);
    await $('.wallet-trigger').click();
    await $('#wallet-amount').fill('235');
    const input = await $('#wallet-amount').elementHandle();
    const y = await scroll($('#content'));
    const href = page.url();
    const section = $('#reader article h3').nth(22);
    await $('#reader .outline-items > button').nth(3).click();
    await $('#reader .outline-items button.sub').nth(22).click();
    const top = (await box(section))[1];
    const table = '|'+ ' Example |'.repeat(16)+'\n|'+'---|'.repeat(16)+'\n|'+' Table cell |'.repeat(16);
    const sample = [
      '## Example Section', 'Text **Bold** *Italic* and `inline`.',
      '1. One\n   - Nested\n2. Two', '- [x] Completed\n- [ ] Unchecked',
      '> Quote', '~~~js\nlet example = true;\n~~~', '---', table,
      '[Local](#example-section) [Link](https://example.com) ![Brand](assets/art/best.svg)',
      '<script>window.UNSAFE=true</script>', '<img src=x onerror="window.UNSAFE=true">',
      '[Unsafe](javascript:alert%281%29) ![unsafe](data:text/html,boom)',
    ].join('\n\n');
    const changed = source.replace('\n\n','\n\n'+sample+'\n\n');
    const started=Date.now();
    await writeFile(file,changed);
    await $('#reader .table-scroll').waitFor({state:'attached'});
    console.log('Save-to-render latency (ms)',Date.now()-started);
    assert.ok(Date.now()-started<1250);
    near((await box(section))[1],top);
    assert.ok(await $('#reader .outline-items button.sub').nth(22).isVisible());
    assert.equal(await $('#reader .outline-items > button').first().getAttribute('aria-expanded'),null);
    assert.equal(await input.evaluate(el=>el.isConnected&&el.value),'235');
    assert.equal(await scroll($('#content')),y);
    assert.equal(page.url(),href);
    const rendered = await $('#reader article strong').first().elementHandle();
    await pause(1050);
    assert.ok(await rendered.evaluate(el=>el.isConnected && el.textContent==='Bold'));
    for (const selector of ['em','ol ul','li.task-list-item input:checked','blockquote','hr','pre code','p code','a[target=_blank]','img[alt=Brand]']) {
      assert.ok(await $('#reader article '+selector).count(),selector);
    }
    assert.ok(await $('#reader .table-scroll').evaluate(el=>el.scrollWidth>el.clientWidth));
    assert.ok(await doc.evaluate(el=>el.scrollWidth===el.clientWidth));
    assert.equal(await $('#reader article :is(script,[onerror],a[href^="javascript:"],img[src^="data:"])').count(),0);
    assert.equal(await page.evaluate(()=>window.UNSAFE),undefined);
    await $('#reader article a[href^="#"]').click();
    assert.equal(page.url(),href);
    assert.ok(await $('#reader img[alt=Brand]').evaluate(el=>el.naturalWidth>0));
    await rename(file,file+'.offline');
    await $('#reader .problem').waitFor();
    assert.equal(await $('#reader .table-scroll').count(),1);
    await writeFile(file,source);
    await $('#reader .problem').waitFor({state:'hidden'});
    assert.equal(await $('#reader .table-scroll').count(),0);
    assert.equal(await input.evaluate(el=>el.isConnected&&el.value),'235');
    await rename(file,file+'.missing');
    await page.reload();
    await ready(page);
    await $('#reader .problem button').waitFor();
    await $('.wallet-trigger').click();
    await $('#wallet-amount').fill('115');
    await copyFile(file+'.missing',file);
    await $('#reader .problem button').click();
    await $('#reader article h1').waitFor();
    assert.equal(await $('#wallet-amount').inputValue(),'115');
    assert.equal(await readFile(file,'utf8'),source);
    console.log('File saves, anchors, all Markdown formats, filtering, failure and recovery passed');
  } finally {
    if (service) service.kill();
    await rm(dir,{recursive:true,force:true});
  }
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try {
    const page=await browser.newPage({viewport:{width:1440,height:900}});
    const requests=[], errors=[];
    page.setDefaultTimeout(6500);
    page.on('pageerror',e=>{errors.push(e.message); console.error(e);});
    page.on('request',r=>{if (/REQUIREMENTS\.md|\/reader[.-]|marked\.esm/.test(r.url())) requests.push(r.url());});
    if(!process.env.SBET_UPDATES_ONLY) await checkModes(page,requests);
    if(!published) await checkUpdates(page);
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
})().catch(error=>{console.error(error); process.exitCode=1;});
