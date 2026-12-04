import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
const browser=await chromium.launch({headless:true,channel:'chrome'}),page=await browser.newPage({viewport:{width:390,height:844}});
await page.goto('http://localhost:5173/#/teams');await page.getByRole('button',{name:'AI 为我推荐',exact:true}).click();
async function match(text){await page.getByLabel('补充参赛需求',{exact:true}).fill(text);await page.getByRole('button',{name:'重新匹配',exact:true}).click();await page.waitForTimeout(600);}
await match('商业');assert.equal(await page.locator('.team-card').count(),1);assert.ok((await page.locator('.team-card').innerText()).includes('商业创业'));assert.ok((await page.locator('.intent-summary').innerText()).includes('商业创业'));assert.equal((await page.locator('main').innerText()).includes('未参与评分'),false);assert.equal((await page.locator('main').innerText()).includes('不参与评分'),false);assert.equal((await page.locator('.team-existing').innerText()).includes('已有技能'),false);await page.screenshot({path:'tests/portrait-intent.png'});
await match('商业 产品设计 每周8小时');assert.equal(await page.locator('.team-card').count(),1);assert.equal(await page.locator('.match-facts').first().locator('dd').first().innerText(),'产品设计');
await match('商业 每周4小时');assert.equal(await page.locator('.team-card').count(),0);assert.ok((await page.locator('main').innerText()).includes('没有符合参赛需求'));
await match('未知的特殊比赛描述');assert.equal(await page.locator('.team-card').count(),0);assert.ok((await page.locator('.intent-summary').innerText()).includes('暂未识别'));
await match('');assert.equal(await page.locator('.team-card').count(),3);
await page.goto('http://localhost:5173/#/');const bounds=await page.locator('.hero .button').first().boundingBox();assert.ok(bounds.height<=56&&bounds.height>=44);await page.screenshot({path:'tests/portrait-home.png'});
console.log('PASS: commercial intent, combined constraints, honest empty results, unknown input, reset, compact home and role-only cards');await browser.close();
