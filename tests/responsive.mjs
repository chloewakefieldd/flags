import {openPractice} from './open-practice.mjs';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium, webkit} from 'playwright';
import {launchQaBrowser} from './qa-browser.mjs';

const countries = JSON.parse(await readFile(new URL('../src/countries.json',import.meta.url),'utf8'));
const sizes = [[320,568],[390,844],[430,932],[600,960],[768,1024],[1024,768],[1366,768],[1920,1080],[2560,1440],[667,375],[844,390]];
const unusual = ['np','ch','qa',countries.reduce((a,b)=>a.name.length>b.name.length?a:b).id];
const base = process.env.QA_URL || 'http://127.0.0.1:4173';
const failures = [];
const shardCount=Number(process.env.QA_SHARD_COUNT??1),shardIndex=Number(process.env.QA_SHARD_INDEX??0);
assert.ok(Number.isInteger(shardCount)&&shardCount>0&&Number.isInteger(shardIndex)&&shardIndex>=0&&shardIndex<shardCount,'valid shard configuration');
// The offline shard has a second browser process. Give it fewer flags
// rather than adding more parallel processes or reducing coverage.
const flagOwners=Array.from({length:countries.length},(_,index)=>index%shardCount);
const offlineShard=shardCount-1;
if(shardCount===5){
  // Keep the offline runner light: redistribute 16 of its 39 countries
  // evenly, retaining all countries and their original viewport parity.
  let moved=0;
  for(let index=offlineShard;index<countries.length&&moved<16;index+=shardCount){
    flagOwners[index]=moved%offlineShard;
    moved++;
  }
  assert.equal(moved,16);
}
assert.equal(flagOwners.length,countries.length);
assert.ok(flagOwners.every(owner=>owner>=0&&owner<shardCount));
const owns=index=>flagOwners[index]===shardIndex;
// Balance viewport work independently of the fixed country partition. Long
// country names require more reveal-letter clicks; touch cases add gestures.
// The keyboard and offline jobs are accounted for when assigning cases.
const layoutLoads=Array.from({length:shardCount},(_,index)=>(index===0?12:0)+(shardCount>1&&index===offlineShard?90:0));
const layoutCases=sizes.flatMap(([width,height],i)=>['dark','light'].map((theme,j)=>{
  const target=countries.find(c=>c.id===unusual[(i+j)%unusual.length]);
  return {id:i*2+j,weight:20+target.name.length+(width<768||height<=480?10:0)};
}));
const layoutOwners=new Map();
for(const item of layoutCases.sort((a,b)=>b.weight-a.weight||a.id-b.id)){
  const owner=layoutLoads.indexOf(Math.min(...layoutLoads));
  layoutOwners.set(item.id,owner);
  layoutLoads[owner]+=item.weight;
}
assert.equal(layoutOwners.size,sizes.length*2,'every viewport/theme case assigned exactly once');
const ownsLayout=index=>layoutOwners.get(index)===shardIndex;
let layoutChecks=0,flagChecks=0;
function close(a,b,tolerance=2){return Math.abs(a-b)<=tolerance;}
async function noOverflow(page,label){
  const {width,scrollWidth}=await page.evaluate(()=>({width:document.documentElement.clientWidth,scrollWidth:document.documentElement.scrollWidth}));
  assert.ok(scrollWidth<=width+1,label+': horizontal overflow '+scrollWidth+' > '+width);
}
async function checkLayout(page,width,height,id){
  const layout = await page.evaluate(()=>{
    const box=selector=>{const r=document.querySelector(selector).getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,right:r.right,bottom:r.bottom};};
    const flag=document.querySelector('.flag');
    const card=document.querySelector('.answer-card');
    const style=getComputedStyle(card);
    return {
      flag:box('.flag'), flagArea:box('.flag-picture'), map:box('.map-picture'), toolbar:box('.map-toolbar'),
      mode:box('.mode-switch'), hint:box('.hint-area'), row:box('.entry-row'),
      ratio:flag.naturalWidth/flag.naturalHeight, radius:getComputedStyle(flag).borderTopLeftRadius,
      answerWidth:card.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight)
    };
  });
  assert.ok(layout.flag.width>0 && layout.flag.height>0,'flag has nonzero dimensions');
  assert.ok(Math.abs(layout.flag.width/layout.flag.height-layout.ratio)<.04,'flag aspect ratio preserved');
  assert.ok(layout.flag.width<=layout.flagArea.width+2 && layout.flag.height<=layout.flagArea.height+2,'flag contained');
  if(id==='np')assert.equal(layout.radius,'0px','Nepal shape preserved');
  else assert.notEqual(layout.radius,'0px','rectangular flag rounded');
  assert.ok(close(layout.map.width/layout.map.height,2,.04),'map aspect ratio');
  assert.ok(layout.toolbar.y>=layout.map.bottom-1,'map controls outside map at every breakpoint');
  if(layout.answerWidth>=700) assert.ok(close(layout.mode.y+layout.mode.height/2,layout.hint.y+layout.hint.height/2,3),'wide hint shares mode row');
  else assert.ok(layout.hint.y>=layout.row.bottom-1,'narrow hint below input');
}
for(const [browserName, browserType] of [['Chromium',chromium],['WebKit',webkit]].filter(([name])=>!process.env.QA_BROWSER||name.toLowerCase()===process.env.QA_BROWSER)){
  const {browser,close:closeBrowser}=await launchQaBrowser(browserType,{headless:true});
  try {
    async function checkLayouts(){
    const started=Date.now();
    const cases=[];
    for(let i=0;i<sizes.length;i++){
      const [width,height]=sizes[i];
      for(const theme of ['dark','light']){
        if(!ownsLayout(i*2+(theme==='light'?1:0)))continue;
        cases.push(async()=>{
        layoutChecks++;
        const label=browserName+' '+width+'x'+height+' '+theme;
        const context=await browser.newContext({viewport:{width,height},isMobile:width<768 || height<=480,hasTouch:width<768 || height<=480,reducedMotion:'reduce'});
        try {
          const page=await context.newPage();
          page.setDefaultTimeout(5000);
          const started=performance.now();
          let last=started;
          const timing=stage=>{
            const now=performance.now();
            console.log(label+' '+stage+': '+Math.round(now-last)+'ms (total '+Math.round(now-started)+'ms)');
            last=now;
          };
          // One full real-time feedback check in each engine; advance only
          // repeated viewport checks. Install before application navigation.
          const controlled=i!==0||theme!=='dark';
          if(controlled)await page.clock.install();
          const errors=[];
          page.on('pageerror',error=>errors.push(error.message));
          const target=countries.find(c=>c.id===unusual[(i+(theme==='light'?1:0))%unusual.length]);
          const seed=(countries.indexOf(target)+.5)/countries.length;
          await page.addInitScript(({theme,seed})=>{
            localStorage.setItem('flags-theme',theme);
            localStorage.setItem('flags-answer-mode','type');
            Math.random=()=>seed;
          },{theme,seed});
          await openPractice(page,base);
          await page.waitForFunction(()=>{
            const image=document.querySelector('.flag');
            if(!image?.complete||!image.naturalWidth)return false;
            const r=image.getBoundingClientRect();
            return Math.abs(r.width/r.height-image.naturalWidth/image.naturalHeight)<.04;
          });
          await noOverflow(page,label);
          if(width>=1024){
            const navLayout=await page.evaluate(()=>{
              const nav=document.querySelector('.practice .main-navigation'),metadata=document.querySelector('.round-bar');
              const left=nav.querySelector('.new-game-nav').getBoundingClientRect(),right=nav.querySelector('[aria-label="Statistics"]').getBoundingClientRect(),m=metadata.getBoundingClientRect(),n=nav.getBoundingClientRect();
              return {contained:m.top>=n.top-1&&m.bottom<=n.bottom+1,clear:m.left>=left.right+4&&m.right<=right.left-4};
            });
            assert.ok(navLayout.contained&&navLayout.clear,'round metadata shares the navigation row without obscuring controls');
          }
          const currentId=await page.locator('.flag').getAttribute('src');
          assert.equal(currentId,'/flags/'+target.id+'.svg');
          await checkLayout(page,width,height,target.id);
          timing('navigation and initial geometry');
          const hint=page.getByRole('button',{name:'Reveal letter'});
          const card=page.locator('.answer-card');
          const before=(await card.boundingBox()).height;
          // One consistent DOM snapshot for independent rectangle reads.
          const sharedSelectors=['.intro','.flag-picture','.map-picture','.mode-switch'];
          const geometry=(typing=true)=>page.evaluate(selectors=>selectors.map(selector=>{
            const node=document.querySelector(selector);
            if(!node)throw Error('Missing geometry element: '+selector);
            const r=node.getBoundingClientRect();
            return {x:r.x+scrollX,y:r.y+scrollY,width:r.width,height:r.height};
          }),typing?[...sharedSelectors,'.entry-row']:sharedSelectors);
          const initial=await geometry();
          await hint.click();
          assert.ok(await page.locator('.hint-spelling').isVisible());
          // Keep the full repeated pointer interaction in the real-time
          // reference case. All other cases still click the first reveal,
          // then exercise the actual button's keyboard activation. This
          // avoids repeating Playwright's pointer stability wait per letter.
          for(let k=0;k<50 && await hint.isEnabled();k++){
            if(controlled)await hint.press('Enter');
            else await hint.click();
          }
          assert.ok(!(await hint.isEnabled()),'fully revealed hint disables the button');
          assert.equal(await page.locator('.hint-spelling').textContent(),target.name.normalize('NFC'),'all letters are revealed in order');
          const hintLayout=await page.locator('#hint-spelling').evaluate(node=>({
            fits:node.scrollHeight<=node.clientHeight+1&&node.scrollWidth<=node.clientWidth+1,
            cardHeight:document.querySelector('.answer-card').getBoundingClientRect().height
          }));
          assert.ok(hintLayout.fits,'complete revealed spelling fits without scrolling');
          assert.ok(close(before,hintLayout.cardHeight,1),'revealing letters does not shift layout');
          await noOverflow(page,label+' hints');
          const input=page.getByRole('textbox',{name:'Enter the country name exactly'});
          await input.fill('not a country');
          await input.press('Enter');
          await page.waitForFunction(()=>document.querySelector('input.incorrect'));
          assert.ok(await page.locator('.field-feedback.incorrect').isVisible());
          assert.ok(close(before,(await card.boundingBox()).height,1),'incorrect feedback does not shift layout');
          const afterHint=await geometry();
          for(let j=0;j<initial.length;j++)for(const key of ['x','y','width','height'])assert.ok(close(initial[j][key],afterHint[j][key],1),'hint geometry stable '+j+' '+key);
          await page.getByRole('button',{name:'Multiple choice'}).click();
          const choiceGeometry=await geometry(false);
          for(let j=0;j<4;j++){
            for(const key of ['x','y','width','height'])assert.ok(close(initial[j][key],choiceGeometry[j][key],1),'mode geometry stable '+j+' '+key);
          }
          assert.ok(!(await hint.isVisible()),'no letter hint in choice mode');
          assert.equal(await page.locator('.choices button').count(),4);
          await noOverflow(page,label+' choices');
          timing('hints and answer mode');
          const choice=page.locator('.choices button').filter({has:page.getByText(target.name,{exact:true})});
          const index=await choice.evaluate(button=>Array.from(button.parentElement.children).indexOf(button));
          await page.keyboard.press('ABCD'[index].toLowerCase());
          // Feedback is transient (one second). Under runner contention the
          // durable facts panel also proves the keyboard answer was accepted.
          await page.waitForFunction(id=>document.querySelector('.choices button.correct')||document.querySelector('.flag-facts')?.dataset.country===id,target.id);
          // Use the actual timer callback after observing accepted-answer
          // feedback, rather than bypassing the state transition.
          if(controlled)await page.clock.fastForward(1000);
          await page.waitForFunction(()=>document.querySelector('.round').textContent.includes('02'));
          timing(controlled?'controlled feedback and progression':'real-time feedback and progression');
          await page.waitForFunction(()=>{const image=document.querySelector('.flag');return image?.complete && image.naturalWidth>0;});
          await noOverflow(page,label+' next round');
          if(width>=1024&&height>=768){
            const fit=await page.locator('.flag-facts').evaluate(node=>({bottom:node.getBoundingClientRect().bottom+scrollY,height:innerHeight,sections:[...document.querySelector('.practice').children].filter(el=>!el.hidden).map(el=>({name:el.className,height:Math.round(el.getBoundingClientRect().height)}))}));
            assert.ok(fit.bottom<=fit.height+2,label+' flag facts fit desktop viewport: '+JSON.stringify(fit));
          }
          const world=page.locator('.world');
          // The viewBox also changes when ResizeObserver measures the new map.
          // Test the camera zoom itself, not a string affected by layout.
          await page.waitForFunction(()=>Number(document.querySelector('.world')?.dataset.zoom)===1);
          const plainWheelAllowed=await world.evaluate(node=>node.dispatchEvent(new WheelEvent('wheel',{deltaY:-180,bubbles:true,cancelable:true})));
          assert.equal(plainWheelAllowed,true,'plain wheel must not prevent default scrolling');
          await world.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
          assert.equal(Number(await world.getAttribute('data-zoom')),1,'plain wheel does not change camera zoom');
          const modifiedWheelAllowed=await world.evaluate(node=>{const r=node.getBoundingClientRect();return node.dispatchEvent(new WheelEvent('wheel',{deltaY:-180,ctrlKey:true,clientX:r.x+r.width/2,clientY:r.y+r.height/2,bubbles:true,cancelable:true}));});
          assert.equal(modifiedWheelAllowed,false,'modified wheel handles map zoom');
          await page.waitForFunction(()=>Number(document.querySelector('.world')?.dataset.zoom)>1);
          await page.getByRole('button',{name:'Zoom in',exact:true}).click();
          assert.ok(await page.getByRole('button',{name:'Zoom out',exact:true}).isEnabled());
          await page.getByRole('button',{name:'Show whole world',exact:true}).click();
          assert.ok(!(await page.getByRole('button',{name:'Zoom out',exact:true}).isEnabled()));
          if(width<768 || height<=480) {
            const result=await world.evaluate(node=>{
              const r=node.getBoundingClientRect(), x=r.x+r.width/2, y=r.y+r.height/2;
              function dispatch(type,touches) {
                const event=new Event(type,{bubbles:true,cancelable:true});
                Object.defineProperty(event,'touches',{value:touches});
                node.dispatchEvent(event);
                return event.defaultPrevented;
              }
              const single=dispatch('touchstart',[{clientX:x,clientY:y}]);
              const pinch=dispatch('touchstart',[{clientX:x-20,clientY:y},{clientX:x+20,clientY:y}]);
              const moved=dispatch('touchmove',[{clientX:x-40,clientY:y},{clientX:x+40,clientY:y}]);
              dispatch('touchend',[]);
              return {single,pinch,moved};
            });
            assert.equal(result.single,false,'single finger preserves normal scrolling at world scale');
            assert.equal(result.pinch,true,'pinch is handled by map');
            assert.equal(result.moved,true,'pinch movement handled by map');
            await page.waitForFunction(()=>document.querySelector('.map-picture').classList.contains('zoomed'));
            await page.getByRole('button',{name:'Show whole world',exact:true}).click();
          }
          timing('map interactions');
          assert.equal(await page.getByRole('button',{name:'How to play',exact:true}).count(),0,'help is no longer in the toolbar');
          await page.getByRole('button',{name:'Settings',exact:true}).click();
          const settingsDialog=page.getByRole('dialog',{name:'Settings'});
          await settingsDialog.getByRole('tab',{name:'How to play',exact:true}).click();
          assert.ok(await settingsDialog.getByRole('heading',{name:'Type answer',exact:true}).isVisible());
          assert.equal(await settingsDialog.getByRole('heading',{name:'Offline practice',exact:true}).count(),0,'offline is in Preferences');
          assert.equal(await settingsDialog.getByRole('button',{name:'Start game'}).count(),0,'help has no redundant Apply');
          assert.equal(await settingsDialog.getByRole('button',{name:'Reset all data',exact:true}).count(),0);
          assert.equal(await settingsDialog.locator('.help-topic').count(),7);
          assert.ok(await settingsDialog.getByRole('heading',{name:'Other games',exact:true}).isVisible());
          assert.equal(await settingsDialog.locator('.help-reference[open]').count(),0,'long reference material is collapsed');
          assert.equal(await settingsDialog.locator('.help-reference summary svg').count(),2,'custom disclosure chevrons');
          const helpSelection=await settingsDialog.locator('.help-intro').evaluate(el=>{const style=getComputedStyle(el);return style.getPropertyValue('user-select')||style.getPropertyValue('-webkit-user-select');});
          assert.equal(helpSelection,'text','help remains selectable');
          assert.equal(await settingsDialog.locator('.settings-body').evaluate(body=>body.scrollWidth>body.clientWidth+1),false,'help fits horizontally');
          await settingsDialog.getByRole('button',{name:'Close settings'}).click();
          timing('help settings');
          await page.getByRole('button',{name:'New game',exact:true}).click();
          const newGameDialog=page.getByRole('dialog',{name:'New game'});
          await newGameDialog.getByRole('tab',{name:'Question style',exact:true}).click();
          const roundBeforeTheme=await page.locator('.round').innerText();
          assert.equal(await newGameDialog.getByRole('button',{name:'Reset all data',exact:true}).count(),0,'reset is not a global footer action');
          assert.equal(await newGameDialog.getByRole('tab').count(),7+await newGameDialog.getByRole('tab',{name:'Quiz with Friends',exact:true}).count()+await newGameDialog.getByRole('tab',{name:'Around the World with Friends',exact:true}).count());
          assert.equal(await newGameDialog.locator('.quiz-configuration').getByRole('tab').count(),4);
          const gameLayout=await newGameDialog.evaluate(node=>{
            const picker=node.querySelector('.game-mode-picker'),pane=node.querySelector('.game-configuration'),a=picker.getBoundingClientRect(),b=pane.getBoundingClientRect();
            return {sideBySide:b.left>a.right&&Math.abs(a.top-b.top)<2,stacked:b.top>=a.bottom,overflow:node.querySelector('.new-game-content').scrollWidth>node.querySelector('.new-game-content').clientWidth+1};
          });
          assert.equal(gameLayout.overflow,false,'game selection fits horizontally');
          assert.ok(width>=768?gameLayout.sideBySide:gameLayout.stacked,'game selector layout adapts to viewport');
          const gameTabs=newGameDialog.getByRole('tablist',{name:'Game mode',exact:true});
          assert.equal(await gameTabs.getAttribute('aria-orientation'),width>=768?'vertical':'horizontal');
          assert.equal(await gameTabs.getByRole('tab',{name:'Quiz',exact:true}).getAttribute('aria-selected'),'true');
          assert.equal(await newGameDialog.getByRole('heading',{name:'Quiz',exact:true}).count(),0);
          if(width>=768){
            const first=await gameTabs.getByRole('tab',{name:'Quiz',exact:true}).boundingBox(),second=await newGameDialog.getByRole('tab',{name:'Question style',exact:true}).boundingBox();
            assert.ok(Math.abs(first.y-second.y)<=1,'primary and secondary tabs share their top edge');
          }
          async function checkSettingsPanel(){
            const fit=await newGameDialog.evaluate(node=>{
              const body=node.querySelector('.settings-body'),tiles=[...body.querySelectorAll('.setting-option-body,.theme-option')];
              const rects=tiles.map(el=>el.getBoundingClientRect());
              const overlap=rects.some((a,i)=>rects.slice(i+1).some(b=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1));
              const stacked=tiles.every(el=>{const icon=el.querySelector('svg,.setting-number'),label=el.querySelector('.setting-option-copy')??el.querySelector('span');return icon&&label&&icon.getBoundingClientRect().bottom<=label.getBoundingClientRect().top+1;});
              // Use layout bounds, rather than font- or path-specific ink bounds,
              // to check that the real icon/label pair is vertically centred.
              const margins=tiles.filter(el=>!el.closest('.setting-region,.setting-length')).map(el=>{
                const tile=el.getBoundingClientRect(),icon=el.querySelector('svg').getBoundingClientRect(),label=(el.querySelector('.setting-option-copy')??el.querySelector('span')).getBoundingClientRect();
                return {label:el.textContent,above:icon.top-tile.top,below:tile.bottom-label.bottom};
              });
              const unbalanced=margins.filter(({above,below})=>Math.abs(above-below)>2);
              const descriptionMargins=[...body.querySelectorAll('.setting-description')].map(el=>{
                const range=document.createRange();range.selectNodeContents(el);
                const text=range.getBoundingClientRect(),block=el.getBoundingClientRect();
                return {label:el.textContent,above:text.top-block.top,below:block.bottom-text.bottom};
              });
              const offCentreDescriptions=descriptionMargins.filter(({above,below})=>Math.abs(above-below)>4);
              return {overflow:body.scrollWidth>body.clientWidth+1,overlap,stacked,unbalanced,offCentreDescriptions,required:body.scrollHeight,available:body.clientHeight};
            });
            assert.equal(fit.overflow,false,'settings fit horizontally');
            assert.equal(fit.overlap,false,'settings tiles do not overlap');
            assert.equal(fit.stacked,true,'settings icons above labels');
            assert.deepEqual(fit.unbalanced,[],'icon and label pairs have balanced vertical margins');
            assert.deepEqual(fit.offCentreDescriptions,[],'descriptions are vertically centred within their reserved area');
            if(width>=1024&&height>=900){
              const contentFits=await newGameDialog.locator('.new-game-content').evaluate(el=>el.scrollHeight<=el.clientHeight+2);
              assert.ok(contentFits&&fit.required<=fit.available+2,'desktop settings fit without scrolling: '+JSON.stringify(fit));
            }
          }
          const settingsTop=(await newGameDialog.boundingBox()).y;
          if(await page.evaluate(()=>matchMedia('(hover:hover) and (pointer:fine)').matches)){
            const selectedTab=newGameDialog.getByRole('tab',{name:'Question style',exact:true});
            await page.mouse.move(1,1);
            const selectedBackground=await selectedTab.evaluate(el=>getComputedStyle(el).backgroundColor);
            await selectedTab.hover();
            assert.equal(await selectedTab.evaluate(el=>getComputedStyle(el).backgroundColor),selectedBackground,'hover preserves selected tab background');
          }
          const clueBank=newGameDialog.getByRole('radiogroup',{name:'Question type',exact:true});
          assert.ok(await clueBank.getByRole('radio',{name:'Flag and map',exact:true}).isChecked());
          assert.equal(await clueBank.getByRole('radio').count(),6);
          assert.equal(await newGameDialog.locator('.setting-option-check').count(),0,'no selection ticks');
          await clueBank.getByText('Flag only',{exact:true}).click();
          assert.ok(await clueBank.getByRole('radio',{name:'Flag only',exact:true}).isChecked());
          await checkSettingsPanel();
          assert.equal(await newGameDialog.getByRole('tab',{name:'Question style',exact:true}).getAttribute('data-pending'),'true');
          const optionSelection=await clueBank.locator('.setting-option').first().evaluate(el=>{const style=getComputedStyle(el);return style.getPropertyValue('user-select')||style.getPropertyValue('-webkit-user-select');});
          assert.equal(optionSelection,'none','option text cannot be highlighted');
          await page.mouse.click(1,1);
          assert.ok(await newGameDialog.isVisible(),'backdrop cannot discard pending changes');
          assert.ok(await clueBank.getByRole('radio',{name:'Flag only',exact:true}).isChecked());
          await page.keyboard.press('Escape');
          assert.ok(await newGameDialog.isVisible(),'Escape cannot discard pending changes');
          await newGameDialog.getByRole('tab',{name:'Region',exact:true}).click();
          assert.ok(Math.abs((await newGameDialog.boundingBox()).y-settingsTop)<=1,'settings header remains stationary');
          const regionBank=newGameDialog.getByRole('radiogroup',{name:'Region',exact:true});
          assert.equal(await regionBank.getByRole('radio').count(),7);
          assert.equal(await regionBank.locator('svg.region-icon').count(),7);
          assert.equal(await regionBank.locator('[data-value="World"] svg').getAttribute('viewBox'),'0 4 80 46','world map uses a tighter undistorted frame');
          const regionLayout=await regionBank.evaluate(node=>{
            const tiles=[...node.querySelectorAll('.setting-option')].map(el=>el.getBoundingClientRect());
            return {worldSpans:Math.abs(tiles[0].width-node.clientWidth)<=2,rows:tiles.slice(1).map(rect=>Math.round(rect.top))};
          });
          assert.ok(regionLayout.worldSpans,'World spans the region grid');
          assert.equal(new Set(regionLayout.rows).size,2,'six continents occupy two balanced rows');
          assert.equal(await newGameDialog.getByRole('radiogroup',{name:'Practice mode',exact:true}).count(),0,'Region is independent of session');
          await regionBank.getByRole('radio',{name:'Europe',exact:true}).locator('..').click();
          assert.ok(await regionBank.getByRole('radio',{name:'Europe',exact:true}).isChecked());
          await checkSettingsPanel();
          assert.equal(await newGameDialog.getByRole('tab',{name:'Region',exact:true}).getAttribute('data-pending'),'true');
          assert.equal(await newGameDialog.getByRole('tab',{name:'Practice mode',exact:true}).getAttribute('data-pending'),'false');
          await newGameDialog.getByRole('tab',{name:'Practice mode',exact:true}).click();
          const practiceBank=newGameDialog.getByRole('radiogroup',{name:'Practice mode',exact:true});
          assert.equal(await practiceBank.getByRole('radio').count(),6);
          assert.ok(await practiceBank.getByRole('radio',{name:'Random',exact:true}).isChecked());
          assert.equal(await newGameDialog.getByRole('radiogroup',{name:'Region',exact:true}).count(),0);
          const lengthBank=newGameDialog.getByRole('radiogroup',{name:'Exam length',exact:true});
          assert.equal(await lengthBank.count(),0,'ordinary practice has no length control');
          await practiceBank.getByRole('radio',{name:'Exam',exact:true}).locator('..').click();
          await lengthBank.getByRole('radio',{name:'10 countries',exact:true}).locator('..').click();
          assert.ok(await lengthBank.getByRole('radio',{name:'10 countries',exact:true}).isChecked());
          if(height<600){
            const layout=await newGameDialog.evaluate(node=>{
              const content=node.querySelector('.new-game-content'),footer=node.querySelector('.settings-footer');
              const box=content.getBoundingClientRect(),actions=footer.getBoundingClientRect();
              return {available:content.clientHeight,scrollable:content.scrollHeight>content.clientHeight,bottom:box.bottom,footerTop:actions.top};
            });
            assert.ok(layout.available>0&&layout.scrollable&&layout.bottom<=layout.footerTop+1,'short screens scroll the configuration independently of the footer');
          }
          await practiceBank.getByRole('radio',{name:'Random',exact:true}).locator('..').click();
          assert.equal(await lengthBank.count(),0,'leaving exam removes length control');
          await practiceBank.getByRole('radio',{name:'Exam',exact:true}).locator('..').click();
          assert.ok(await lengthBank.getByRole('radio',{name:'All',exact:true}).isChecked(),'old exam limit does not leak into a new mode');
          await lengthBank.getByRole('radio',{name:'10 countries',exact:true}).locator('..').click();
          await checkSettingsPanel();
          await newGameDialog.getByRole('tab',{name:'Difficulty',exact:true}).click();
          assert.ok(await newGameDialog.getByRole('radiogroup',{name:'Multiple choice',exact:true}).isVisible());
          assert.deepEqual(await newGameDialog.locator('.settings-answers .setting-label').allTextContents(),['Spelling','Multiple choice'],'spelling precedes multiple-choice difficulty');
          await checkSettingsPanel();
          assert.ok(await newGameDialog.getByRole('button',{name:'Start game'}).isEnabled());
          await newGameDialog.getByRole('tab',{name:'Around the world',exact:true}).click();
          assert.equal(await newGameDialog.getByRole('tab').count(),3+await newGameDialog.getByRole('tab',{name:'Quiz with Friends',exact:true}).count()+await newGameDialog.getByRole('tab',{name:'Around the World with Friends',exact:true}).count());
          assert.equal(await newGameDialog.locator('.quiz-configuration').count(),0);
          const worldRegions=newGameDialog.getByRole('radiogroup',{name:'Around the world region'});
          assert.equal(await worldRegions.getByRole('radio').count(),7);
          await worldRegions.getByRole('radio',{name:'Around Africa',exact:true}).locator('..').click();
          assert.ok((await newGameDialog.locator('#new-game-mode-description').innerText()).includes('54 countries'));
          assert.equal(await newGameDialog.locator('.new-game-content').evaluate(el=>el.scrollWidth>el.clientWidth+1),false,'regional game configuration fits horizontally');
          await newGameDialog.getByRole('tab',{name:'Quiz',exact:true}).click();
          assert.equal(await newGameDialog.getByRole('tab').count(),7+await newGameDialog.getByRole('tab',{name:'Quiz with Friends',exact:true}).count()+await newGameDialog.getByRole('tab',{name:'Around the World with Friends',exact:true}).count());
          assert.equal(await newGameDialog.getByRole('tab',{name:'Region',exact:true}).getAttribute('data-pending'),'true');
          assert.equal(await newGameDialog.locator('.settings-footer-actions button').count(),1,'new game footer only contains Start game');
          await newGameDialog.getByRole('button',{name:'Close new game',exact:true}).click();
          timing('new game configuration');
          await page.getByRole('button',{name:'Settings',exact:true}).click();
          await settingsDialog.getByRole('tab',{name:'Preferences',exact:true}).click();
          assert.ok(await settingsDialog.getByRole('heading',{name:'Offline practice',exact:true}).isVisible());
          assert.ok(await settingsDialog.getByRole('heading',{name:'Data and progress',exact:true}).isVisible());
          assert.equal(await settingsDialog.getByText('Preferences take effect immediately.',{exact:true}).count(),0,'no redundant preferences notice');
          assert.ok(await settingsDialog.getByRole('button',{name:'Reset all data',exact:true}).isEnabled());
          assert.ok(await settingsDialog.getByRole('button',{name:'Export progress',exact:true}).isVisible());
          const dataButtons=await settingsDialog.locator('.preferences-data button').evaluateAll(buttons=>buttons.map(button=>({button:button.getBoundingClientRect().width,card:button.closest('section').clientWidth-parseFloat(getComputedStyle(button.closest('section')).paddingLeft)-parseFloat(getComputedStyle(button.closest('section')).paddingRight)})));
          assert.ok(dataButtons.every(({button,card})=>Math.abs(button-card)<=2),'data actions fill their cards');
          await settingsDialog.getByRole('button',{name:theme==='dark'?'Light':'Dark',exact:true}).click();
          assert.equal(await page.locator('html').getAttribute('data-theme'),theme==='dark'?'light':'dark');
          const factsToggle=settingsDialog.getByRole('checkbox',{name:/Flag facts/});
          await settingsDialog.locator('.settings-facts-toggle').click();
          assert.equal(await factsToggle.isChecked(),false);
          assert.equal(await page.locator('.flag-facts').count(),0,'facts can be hidden without restarting');
          await settingsDialog.locator('.settings-facts-toggle').click();
          assert.equal(await factsToggle.isChecked(),true);
          assert.ok(await page.locator('.flag-facts').isVisible());
          await settingsDialog.getByRole('button',{name:'System',exact:true}).click();
          assert.equal(await page.evaluate(()=>document.documentElement.dataset.theme),await page.evaluate(()=>matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'));
          await settingsDialog.getByRole('button',{name:theme==='dark'?'Light':'Dark',exact:true}).click();
          await settingsDialog.getByRole('button',{name:'Close settings'}).click();
          assert.equal(await page.locator('.round').innerText(),roundBeforeTheme,'theme changes do not restart quiz');
          await page.getByRole('button',{name:'Settings',exact:true}).click();
          assert.equal(await settingsDialog.getByRole('tab',{name:'Preferences',exact:true}).getAttribute('aria-selected'),'true','reopens last visited tab');
          assert.equal(await settingsDialog.getByRole('button',{name:'Start game'}).count(),0,'no Apply for unchanged preferences');
          await settingsDialog.getByRole('button',{name:'Close settings'}).click();
          assert.deepEqual(errors,[]);
          timing('preferences and theme');
          console.log('PASS '+label);
        }catch(error){failures.push(label+': '+error.message);console.error('FAIL '+label,error);}
        finally{await context.close();}
        });
      }
    }
    // Each task creates and closes its own context. Limit to two concurrent
    // viewport checks to avoid overwhelming the browser while flag QA runs.
    let next=0;
    const workers=Array.from({length:Math.min(2,cases.length)},async()=>{
      while(next<cases.length){const index=next++;await cases[index]();}
    });
    const layoutResults=await Promise.allSettled(workers);
    for(const result of layoutResults)if(result.status==='rejected')throw result.reason;
    if(shardIndex===0){
    const label=browserName+' simulated mobile keyboard';
    const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
    try{
      const page=await context.newPage();
      page.setDefaultTimeout(5000);
      await page.addInitScript(()=>{
        let override=null;
        const viewport=new EventTarget();
        Object.defineProperties(viewport,{height:{get:()=>override??window.innerHeight},offsetTop:{get:()=>0},scale:{get:()=>1}});
        Object.defineProperty(window,'visualViewport',{configurable:true,value:viewport});
        window.qaKeyboard=height=>{override=height;viewport.dispatchEvent(new Event('resize'));};
        localStorage.setItem('flags-answer-mode','type');
      });
      await openPractice(page,base);
      await page.locator('#country-name').evaluate(input=>input.focus({preventScroll:true}));
      await page.evaluate(()=>window.qaKeyboard(280));
      await page.waitForFunction(()=>getComputedStyle(document.querySelector('.practice')).transform!=='none');
      await page.waitForFunction(()=>document.querySelector('.entry-row').getBoundingClientRect().bottom<=281);
      await page.locator('#country-name').evaluate(input=>input.blur());
      await page.evaluate(()=>window.qaKeyboard(null));
      await page.waitForFunction(()=>getComputedStyle(document.querySelector('.practice')).transform==='none');
      console.log('PASS '+label);
    }catch(error){failures.push(label+': '+error.message);console.error('FAIL '+label,error);}
    finally{await context.close();}

    }
    console.log(browserName+' layout checks completed in '+(Date.now()-started)+'ms');
    }

    // Exercise each real Flag component in both browser engines, alternating
    // narrow and desktop slots. The deterministic seed is test-only.
    async function checkFlags(){
    const started=Date.now();
    const flagContext=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'});
    try {
      const page=await flagContext.newPage();
      page.setDefaultTimeout(5000);
      await page.addInitScript(()=>{
        localStorage.removeItem('flags-session-v1');
        localStorage.removeItem('flags-app-v2');
        sessionStorage.removeItem('flags-tab-v1');
        sessionStorage.removeItem('flags-draft-v2');
        localStorage.removeItem('flags-draft-v2');
        const seed=Number(new URL(location.href).searchParams.get('qaSeed'));
        if(Number.isFinite(seed))Math.random=()=>seed;
        localStorage.setItem('flags-answer-mode','type');
      });
      // Keep each country's original viewport and deterministic seed, but
      // group checks by viewport. Full navigations still reset app state;
      // repeatedly resizing between two sizes adds no coverage here.
      const ownedIndices=countries.map((_,i)=>i).filter(owns);
      const previousChecks=flagChecks;
      for(const parity of [0,1]){
        await page.setViewportSize(parity===0?{width:390,height:844}:{width:1440,height:900});
        for(const i of ownedIndices.filter(index=>index%2===parity)){
        flagChecks++;
        const country=countries[i], label=browserName+' flag '+country.id;
        try {
          await openPractice(page,base,{qaSeed:(i+.5)/countries.length},{waitUntil:'domcontentloaded'});
          await page.waitForFunction(()=>document.querySelector('.flag')?.dataset.fitted==='true');
          const data=await page.locator('.flag').evaluate(img=>{
            const r=img.getBoundingClientRect(), p=img.parentElement.getBoundingClientRect();
            return {src:img.getAttribute('src'),w:r.width,h:r.height,x:r.x,y:r.y,pw:p.width,ph:p.height,px:p.x,py:p.y,ratio:img.naturalWidth/img.naturalHeight,
              width:document.documentElement.clientWidth,scrollWidth:document.documentElement.scrollWidth};
          });
          assert.equal(data.src,'/flags/'+country.id+'.svg');
          assert.ok(data.w>0 && data.h>0 && Math.abs(data.w/data.h-data.ratio)<.04,'aspect ratio');
          assert.ok(data.w<=data.pw+1 && data.h<=data.ph+1 && data.x>=data.px-1 && data.y>=data.py-1 && data.x+data.w<=data.px+data.pw+1 && data.y+data.h<=data.py+data.ph+1,'contained in slot');
          assert.ok(close(data.w,data.pw,1)||close(data.h,data.ph,1),'maximised in slot');
          assert.ok(data.scrollWidth<=data.width+1,label+': horizontal overflow '+data.scrollWidth+' > '+data.width);
          if(country.id==='sg'){
            const world=page.locator('.world');
            await world.locator('[data-country-outline]').first().waitFor({state:'attached'});
            assert.equal(await world.locator('[data-country-locator] circle[fill="#ffd095"]').count(),0,'locator must not obscure a real country outline');
            await page.getByRole('button',{name:'Zoom to highlighted country'}).click();
            await page.waitForFunction(()=>Number(document.querySelector('.world')?.dataset.zoom)>40);
            await world.locator('[data-country-locator]').first().waitFor({state:'detached'});
            const polygon=await world.locator('[data-country-outline] path').nth(3).evaluate(path=>{
              const rect=path.getBoundingClientRect();
              return {width:rect.width,height:rect.height};
            });
            assert.ok(Math.min(polygon.width,polygon.height)>=6,'Singapore has a visible territorial highlight after zoom');
            await noOverflow(page,label+' zoom');
          }
        }catch(error){failures.push(label+': '+error.message);console.error('FAIL '+label,error);}
        }
      }
      assert.equal(flagChecks-previousChecks,ownedIndices.length,'every assigned flag checked in this browser');
      console.log(browserName+' shard '+(shardIndex+1)+'/'+shardCount+' completed flag checks');
    }finally{await flagContext.close();}
    console.log(browserName+' flag checks completed in '+(Date.now()-started)+'ms');
    }
    // The two suites have separate contexts, pages and storage. Run every original
    // assertion, but overlap network/auto-advance waits rather than serialising them.
    const results=await Promise.allSettled([checkLayouts(),checkFlags()]);
    for(const result of results)if(result.status==='rejected')throw result.reason;
  }finally{
    const started=Date.now();
    await closeBrowser();
    console.log(browserName+' layout browser closed in '+(Date.now()-started)+'ms');
  }
}
if(failures.length){console.error(failures.join('\n'));process.exitCode=1;}
else console.log('PASS shard '+(shardIndex+1)+'/'+shardCount+': '+layoutChecks+' viewport/theme cases, '+flagChecks+' full-app flag checks'+(shardIndex===0?', mobile keyboard':'')+'.');
