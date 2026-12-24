// Optional local smoke test: no live services, network, accounts or production data.
const {chromium}=require('playwright');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
 try{
 for(const width of [390,1440]){
 const ctx=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',acceptDownloads:true});
 await ctx.addInitScript(()=>Object.defineProperty(navigator,'onLine',{get:()=>false}));
 await ctx.route('**/*',async route=>{
  const url=new URL(route.request().url());
  if(url.hostname==='cdn.jsdelivr.net')return route.fulfill({contentType:'application/javascript',body:`window.supabase={createClient:()=>({auth:{onAuthStateChange:()=>{},getSession:async()=>({data:{session:{user:{id:'fixture-user',email:'fixture@example.test'}}}}),signOut:async()=>{}},from:()=>{throw Error('Live network prohibited')}})};`});
  if(url.hostname==='localhost'){
   const filename=url.pathname==='/'?'index.html':url.pathname.slice(1);
   if(!['index.html','app.js','styles.css'].includes(filename))return route.fulfill({status:404,body:''});
   return route.fulfill({contentType:filename.endsWith('.js')?'application/javascript':filename.endsWith('.css')?'text/css':'text/html',body:fs.readFileSync(path.join(__dirname,'..',filename))});
  } return route.abort();
 });
 const page=await ctx.newPage(),errors=[];page.on('pageerror',err=>errors.push(err.message));
 await page.goto('http://localhost/');
 await page.locator('.app-shell').waitFor({state:'visible'});
 assert.equal(await page.locator('#pageTitle').innerText(),'Today');
 await page.evaluate(()=>{data.sessions.push({id:'foreign-fixture',userID:'another-fixture-user',status:'completed',completedAt:'2026-12-24T18:00:00Z',workout:{id:'foreign',name:'Another member fixture',exercises:[]}});render()});
 assert.equal(await page.locator('#content').getByText('Another member fixture').count(),0);
 await page.locator('[data-start="golf"]').first().click();
 await page.locator('#prepareForm button[type="submit"], #prepareForm button:not([type])').last().click();
 await page.locator('#sessionForm').waitFor();
 const first=page.locator('[data-set-row]').first();
 await first.locator('[data-rpe-value="8"]').click();
 assert.equal(await first.locator('[data-field="rpe"]').inputValue(),'8');
 await page.locator('[data-rest-toggle]').click();
 assert.equal(await page.locator('[data-rest-toggle]').innerText(),'Pause');
 await page.locator('#pauseSession').click();
 await page.locator('[data-resume]').click();
 assert.equal(await page.locator('[data-set-row]').first().locator('[data-field="rpe"]').inputValue(),'8');
 assert.equal(await page.locator('[data-rest-toggle]').innerText(),'Pause');
 assert.equal(await page.locator('dialog').evaluate(el=>el.scrollWidth<=el.clientWidth+2),true,'no dialog horizontal overflow');
 await page.locator('#pauseSession').click();
 await page.locator('#profileButton').click();
 await page.locator('#platesButton').click();
 await page.locator('[name="bar"]').fill('45');await page.locator('[name="target"]').fill('225');
 await page.locator('[name="inventory"]').fill('45:2');
 await page.locator('#plateForm button:not([type])').click();
 assert.match(await page.locator('#plateResult').innerText(),/225 lb/);
 await page.locator('#modal [data-close]').first().click();
 await page.locator('#profileButton').click();
 const downloadPromise=page.waitForEvent('download');await page.locator('#backupButton').click();const download=await downloadPromise;
 const backup=JSON.parse(fs.readFileSync(await download.path(),'utf8'));assert.equal(backup.accountID,'fixture-user');assert.equal(backup.activeSession.sets[0].rpe,'8');
 assert.deepEqual(errors,[]);await ctx.close();console.log('Browser smoke passed:',width);
 }
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
