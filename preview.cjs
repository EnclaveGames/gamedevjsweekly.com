const { chromium }=require('playwright')
const fs=require('node:fs'),assert=require('node:assert')
;(async()=>{
let browser=await chromium.launch({executablePath: '/usr/bin/google-chrome',headless:true})
try {
let ctx=await browser.newContext({permissions:['clipboard-read','clipboard-write']})
let page=await ctx.newPage()
page.on('pageerror',console.error)
await page.route('**/*',route=>{
 let url=new URL(route.request().url()),path='dist'+url.pathname
 if(url.host!=='weekly.test')return route.abort()
 if(!fs.existsSync(path))path+='.html'
 return fs.existsSync(path)?route.fulfill({path}):route.fulfill({status:404,body:''})
})
for(let width of [375,1280]){
 await page.setViewportSize({width,height:900})
 await page.goto('https://weekly.test/243.html')
 await page.locator('a[href^="/unavailable/"]').filter({hasText:'eBay'}).click()
 await page.getByText('Copy URL',{exact:true}).click({timeout:3000})
 assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),'https://js13kgames.com/jobs#ebay')
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width)
 await page.screenshot({path:'test'+width+'.png'})
 await page.locator('main > a').click()
 assert.equal(await page.locator('a:target').innerText().then(x=>x.includes('eBay')),true)
 console.log('passed',width)
}
}finally{await browser.close()}
})()
