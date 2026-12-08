import assert from 'node:assert/strict';
import {webkit} from 'playwright';
const browser=await webkit.launch({headless:true,timeout:10000});
try {
  console.log('Browser connection established');
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  try{
    console.log('Context created');
    const page=await context.newPage();
    console.log('Page created');
    page.setDefaultTimeout(5000);
    page.setDefaultNavigationTimeout(5000);
    await page.setContent('<img src="data:image/svg+xml,%3Csvg%20xmlns=%22http://www.w3.org/2000/svg%22%20width=%2210%22%20height=%2210%22/%3E">');
    await page.waitForFunction(()=>document.querySelector('img').naturalWidth===10,undefined,{timeout:5000});
    assert.equal(page.viewportSize().width,390);
  }finally{await context.close();}
}finally{await browser.close();}
console.log('Native WebKit smoke test passed');
