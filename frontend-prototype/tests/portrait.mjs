import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
const browser=await chromium.launch({headless:true,channel:'chrome'});
const page=await browser.newPage({viewport:{width:390,height:844}});
await page.goto('http://localhost:5173/#/');
await page.waitForTimeout(300);
const routes=['/','/auth','/profile','/teams','/teams/t1','/create','/my-teams','/talent/u2','/messages'];
for(const width of [360,375,390,414,430,1440]){
 await page.setViewportSize({width,height:width===1440?1000:844});
 for(const route of routes){
  await page.goto('http://localhost:5173/#'+route);await page.waitForTimeout(60);
  const layout=await page.evaluate(()=>{const app=document.querySelector('#app'),main=document.querySelector('main'),nav=document.querySelector('.tabbar');return {app:app.getBoundingClientRect().toJSON(),nav:nav.getBoundingClientRect().toJSON(),mainOverflow:main.scrollWidth-main.clientWidth,bodyOverflow:document.documentElement.scrollWidth-innerWidth};});
  assert.equal(layout.bodyOverflow,0,`${width} ${route}: body overflow`);
  assert.ok(layout.mainOverflow<=1,`${width} ${route}: content overflow`);
  assert.equal(Math.round(layout.app.width),width===1440?390:width);
  assert.ok(layout.nav.bottom<=layout.app.bottom+1,`${width} ${route}: nav offscreen`);
 }
}
await page.setViewportSize({width:390,height:844});
await page.goto('http://localhost:5173/#/teams/t1');
await page.getByRole('button',{name:'申请加入',exact:true}).click();
await page.getByLabel('申请留言').fill('每周可投入 10 小时');
const rect=await page.locator('.dialog').boundingBox();assert.ok(rect.y>=0&&rect.y+rect.height<=845);
await page.screenshot({path:'tests/portrait-dialog.png'});
await page.getByRole('button',{name:'关闭',exact:true}).click();
assert.equal(await page.locator('.dialog').count(),0);
assert.equal(await page.locator('body').evaluate(el=>el.classList.contains('dialog-open')),false);
for(const [route,name] of [['/','home'],['/teams','teams'],['/create','create'],['/profile','profile'],['/messages','messages']]){
 await page.goto('http://localhost:5173/#'+route);await page.waitForTimeout(150);await page.screenshot({path:`tests/portrait-${name}.png`});
}
await page.goto('http://localhost:5173/#/');
await page.getByRole('navigation',{name:'主导航'}).getByRole('link',{name:'队伍广场'}).click();
assert.ok(page.url().endsWith('#/teams'));
await page.goto('http://localhost:5173/#/teams/t1');await page.getByRole('button',{name:'返回',exact:true}).click();assert.ok(page.url().endsWith('#/teams'));
console.log('PASS: 9 pages × 6 widths; 390×844 desktop shell; no horizontal overflow; visible tab bar; bottom sheet and back navigation');
await browser.close();
