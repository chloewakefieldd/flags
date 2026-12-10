import assert from 'node:assert/strict';

// Shared layout assertions. The full end-to-end flow and isolated viewport
// sweep use exactly the same measurements and real interaction checks.
export function worldLayoutChecks(page,name){
    const geometry=()=>page.locator('.around-the-world-layout').evaluate(node=>{
      const selectors=['.around-the-world-layout','.around-the-world-flag-panel','.around-the-world-controls','.around-the-world-controls>.mode-switch','.around-the-world-actions','.around-the-world-feedback','.around-the-world-map-visual','.around-the-world-map-frame','.around-the-world-regional'];
      return Object.fromEntries(selectors.map(selector=>{
        const element=selector==='.around-the-world-layout'?node:node.querySelector(selector);
        const b=element.getBoundingClientRect();return [selector,[b.x+scrollX,b.y+scrollY,b.width,b.height]];
      }));
    });
    const assertStable=(before,after,label)=>{
      const changes=Object.keys(before).filter(selector=>before[selector].some((value,index)=>Math.abs(value-after[selector][index])>=2)).map(selector=>({selector,before:before[selector],after:after[selector]}));
      assert.deepEqual(changes,[],label+' '+JSON.stringify(changes));
    };
    const savedWorld=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('flags-game-aroundtheworld-v1')).state);
    const regionCards=page.locator('.around-the-world-region-card');
    const assertRegionCards=async()=>{
      const cards=await regionCards.evaluateAll(cards=>{
        // Index the actual world-map state once per snapshot instead of
        // searching the full SVG separately for every miniature country.
        const claimed=new Map();
        for(const node of document.querySelectorAll('.around-the-world-world-svg [data-country]')){
          if(!claimed.has(node.dataset.country))claimed.set(node.dataset.country,node.dataset.claimed);
        }
        return cards.map(card=>{
        const b=card.getBoundingClientRect(),icon=card.querySelector('.region-icon').getBoundingClientRect(),name=card.querySelector('.around-the-world-region-name').getBoundingClientRect(),count=card.querySelector('.around-the-world-region-count').getBoundingClientRect();
        const countries=[...card.querySelectorAll('[data-region-country]')];
        const consistent=countries.every(node=>claimed.has(node.dataset.regionCountry)&&node.dataset.identified===claimed.get(node.dataset.regionCountry));
        return {name:card.querySelector('.around-the-world-region-name').textContent,icon:icon.height>=20&&icon.bottom<=name.top+1&&name.bottom<=count.top+1&&Math.abs((icon.left+icon.right-b.left-b.right)/2)<2,inside:count.bottom<=b.bottom+1,noBar:!card.querySelector('progress'),consistent,total:countries.length,identified:countries.filter(node=>node.dataset.identified==='true').length};
        });
      });
      assert.ok(cards.every(c=>c.icon&&c.inside&&c.noBar&&c.consistent),'region cards use actual identified-country geography without redundant progress bars: '+JSON.stringify(cards));
      assert.equal(cards.reduce((sum,c)=>sum+c.total,0),195);
    };
    const assertPhoneFits=async(label)=>{
      const bounds=await page.evaluate(()=>{
        const layout=document.querySelector('.around-the-world-layout'),r=layout.getBoundingClientRect();
        const cards=[...document.querySelectorAll('.around-the-world-region-card')];
        const flag=layout.querySelector('.around-the-world-question .flag-picture').getBoundingClientRect(),map=layout.querySelector('.around-the-world-map-frame').getBoundingClientRect(),svg=layout.querySelector('.around-the-world-world-svg').getBoundingClientRect();
        const graphic=layout.querySelector('.around-the-world-world-svg'),v=graphic.viewBox.baseVal,m=graphic.getScreenCTM();
        const start=new DOMPoint(v.x,v.y).matrixTransform(m),end=new DOMPoint(v.x+v.width,v.y+v.height).matrixTransform(m);
        const clues={centreDelta:Math.abs((flag.top+flag.bottom-map.top-map.bottom)/2),aspect:svg.width/svg.height,coverage:Math.max(Math.abs(start.x-map.left),Math.abs(end.x-map.right),Math.abs(start.y-map.top),Math.abs(end.y-map.bottom))};
        const sections=Object.fromEntries(['.screen-navigation','.help-title','.game-header','.around-the-world-map-visual','.around-the-world-controls','.around-the-world-regional','.around-the-world-feedback','.around-the-world-choices','.around-the-world-actions'].map(selector=>{const node=document.querySelector(selector);const b=node?.getBoundingClientRect();return [selector,b?[b.top+scrollY,b.height]:null];}));
        return {viewport:[innerWidth,innerHeight],layoutViewport:[document.documentElement.clientWidth,document.documentElement.clientHeight],visualViewport:[visualViewport?.width,visualViewport?.height],density:getComputedStyle(document.querySelector('.games-screen')).getPropertyValue('--phone-density').trim(),scroll:[document.documentElement.scrollWidth,document.documentElement.scrollHeight],bottom:r.bottom+scrollY,clues,sections,cards:cards.map(card=>{const b=card.getBoundingClientRect();return {name:card.innerText,bottom:b.bottom+scrollY};})};
      });
      assert.ok(bounds.scroll[0]<=bounds.viewport[0]+1&&bounds.scroll[1]<=bounds.viewport[1]+1&&bounds.bottom<=bounds.viewport[1]+1&&bounds.cards.every(card=>card.bottom<=bounds.viewport[1]+1),label+' fits without scrolling: '+JSON.stringify(bounds));
      assert.ok(bounds.clues.centreDelta<2&&Math.abs(bounds.clues.aspect-360/215.28)<.035&&bounds.clues.coverage<1.5,'flag and world map align without letterboxing or distorting geography: '+JSON.stringify(bounds.clues));
      if(bounds.viewport[0]===416&&bounds.viewport[1]===715){
        assert.ok(bounds.bottom<=bounds.viewport[1]-8,'real-phone approximation retains at least 8px of bottom clearance: '+JSON.stringify(bounds));
      }
    };
    const settlePhone=async viewport=>{
      const density=viewport.width<=330||viewport.height<=600?'short':viewport.width<=375||viewport.height<=700?'compact':'regular';
      const ready=(timeout=3500)=>page.waitForFunction(({viewport,density})=>{
        const screen=document.querySelector('.games-screen.wide-screen');
        return screen&&innerWidth===viewport.width&&innerHeight===viewport.height&&getComputedStyle(screen).getPropertyValue('--phone-density').trim()===density;
      },{viewport,density},{timeout,polling:100});
      const observe=()=>page.evaluate(()=>{
        const screen=document.querySelector('.games-screen.wide-screen'),style=getComputedStyle(screen);
        return {inner:[innerWidth,innerHeight],layout:[document.documentElement.clientWidth,document.documentElement.clientHeight],
          visual:[visualViewport?.width,visualViewport?.height,visualViewport?.scale],
          phoneMedia:matchMedia('(max-width:480px)').matches,
          density:style.getPropertyValue('--phone-density').trim(),narrowDensity:style.getPropertyValue('--narrow-density').trim()};
      });
      const settle=async()=>{
        if(name!=='WebKit'){await ready();return true;}
        try{await ready(750);return true;}
        catch(error){
          if(error.name!=='TimeoutError')throw error;
          const observed=await observe();
          // Known mobile emulation issue: viewport and phone MQ are correct,
          // but computed styles still describe the previous narrow layout.
          // Recover early only for that exact signature. Other rendering
          // delays still receive the full normal readiness allowance.
          const stale=observed.inner[0]===viewport.width&&observed.inner[1]===viewport.height&&
            observed.layout[0]===viewport.width&&observed.layout[1]===viewport.height&&
            observed.phoneMedia&&(
              (observed.density===''&&['regular','compact'].includes(observed.narrowDensity))||
              (['regular','compact','short'].includes(observed.density)&&observed.density!==density&&observed.narrowDensity==='')
            );
          if(stale){console.warn('Detected stale WebKit phone styles:',JSON.stringify({viewport,density,observed}));return false;}
          try{await ready();return true;}
          catch(retryError){if(retryError.name!=='TimeoutError')throw retryError;return false;}
        }
      };
      if(!await settle()){
        console.warn('Retrying WebKit phone viewport:',JSON.stringify({viewport,density,observed:await observe()}));
        // Retain the original actual-breakpoint resize recovery.
        await page.setViewportSize({width:520,height:viewport.height});
        await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
        await page.setViewportSize(viewport);
        if(!await settle()){
          // Same fresh-document recovery as before; verify state and history
          // before continuing all original layout and interaction assertions.
          const before=await savedWorld(),historyEntry=await page.evaluate(()=>history.state);
          console.warn('WebKit resize did not settle; reloading at requested phone viewport');
          await page.reload();
          await page.locator('.around-the-world-layout').waitFor({state:'visible'});
          await ready();
          assert.deepEqual(await savedWorld(),before,'viewport recovery preserves the current game');
          assert.deepEqual(await page.evaluate(()=>history.state),historyEntry,'viewport recovery preserves the navigation entry');
        }
      }
      await page.evaluate(async()=>{await document.fonts.ready;await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));window.scrollTo(0,0);});
    };

    async function checkCompactViewports(timing){
      for(const viewport of [{width:440,height:740},{width:416,height:715},{width:390,height:844},{width:360,height:640},{width:320,height:568}]){
        await page.setViewportSize(viewport);
        await settlePhone(viewport);
        await assertRegionCards();
        await assertPhoneFits('reviewed '+viewport.width+'x'+viewport.height);
        const reviewed=await geometry();
        if(viewport.height<=600){
          assert.ok(Math.abs(reviewed['.around-the-world-feedback'][1]-reviewed['.around-the-world-actions'][1])<1,'shortest phones share one feedback/action row');
        }
        await page.getByRole('button',{name:'Next country',exact:true}).click();
        assertStable(reviewed,await geometry(),'phone next round stays stable');
        await assertPhoneFits('unanswered '+viewport.width+'x'+viewport.height);
        await page.getByRole('button',{name:'Skip country',exact:true}).click();
        assertStable(reviewed,await geometry(),'phone skip stays stable');
        await assertPhoneFits('skipped '+viewport.width+'x'+viewport.height);
      }
      timing('five phone viewport layouts');
      for(const viewport of [{width:899,height:850},{width:840,height:850},{width:768,height:850},{width:767,height:850},{width:760,height:850},{width:740,height:850},{width:680,height:850},{width:641,height:850},{width:600,height:850},{width:561,height:850},{width:520,height:760}]){
        await page.setViewportSize(viewport);
        await page.waitForFunction(({width,height})=>{
          const screen=document.querySelector('.games-screen.wide-screen');
          const density=width<=560||height<=790?'compact':'regular';
          if(!screen||innerWidth!==width||innerHeight!==height||getComputedStyle(screen).getPropertyValue('--narrow-density').trim()!==density)return false;
          const gutter=Math.min(20,Math.max(12,width*.026));
          const selector=screen.querySelector('.around-the-world-controls>.mode-switch');
          const help=document.querySelector('.around-the-world-content .game-help summary span');
          return Math.abs(parseFloat(getComputedStyle(screen).paddingLeft)-gutter)<.1&&selector&&parseFloat(getComputedStyle(selector).paddingTop)===2&&help&&getComputedStyle(help).display==='none';
        },viewport);
        await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
        await assertRegionCards();
        const header=await page.locator('.around-the-world-content .game-header').evaluate(node=>{
          const a=node.querySelector('.game-metrics').getBoundingClientRect(),b=node.querySelector('.game-header-actions').getBoundingClientRect();
          const help=node.querySelector('.game-help summary span');
          const metricsEnd=Math.max(...[...node.querySelectorAll('.game-metrics>span')].map(el=>el.getBoundingClientRect().right));
          return {metricsRight:a.right,metricsEnd,actionsLeft:b.left,overlapY:Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top),height:node.getBoundingClientRect().height,iconsOnly:getComputedStyle(help).display==='none'};
        });
        assert.ok(header.actionsLeft>=Math.max(header.metricsRight,header.metricsEnd)-1&&header.overlapY>0&&header.height<=65,'narrow header remains on one row: '+JSON.stringify({viewport,header}));
        assert.equal(header.iconsOnly,true,'narrow layouts use compact header actions');
        await assertPhoneFits('narrow window '+viewport.width+'x'+viewport.height);
        const reviewed=await geometry();
        assert.ok(Math.abs(reviewed['.around-the-world-map-visual'][1]-reviewed['.around-the-world-flag-panel'][1])<2&&reviewed['.around-the-world-controls'][1]>=reviewed['.around-the-world-map-visual'][1]+reviewed['.around-the-world-map-visual'][3]-1,'compact layout keeps the clues side by side and answers below');

        await page.getByRole('button',{name:'Next country',exact:true}).click();
        assertStable(reviewed,await geometry(),'narrow window next round stays stable');
        await page.getByRole('button',{name:'Skip country',exact:true}).click();
        assertStable(reviewed,await geometry(),'narrow window skip stays stable');
        await assertPhoneFits('narrow window reviewed '+viewport.width+'x'+viewport.height);
      }
      timing('eleven narrow viewport layouts');

    }
    return {geometry,assertStable,savedWorld,assertRegionCards,assertPhoneFits,settlePhone,checkCompactViewports};
}

// Start the viewport scenario with real UI actions in a fresh context.
// Reproduce the same reviewed, three-claimed, flat-map, choice-mode state
// without replaying the unrelated Similar Flags or animation journeys.
export async function testWorldLayout(browser,name,base){
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  try{
    const page=await context.newPage(),errors=[];
    page.setDefaultTimeout(8000);
    page.on('pageerror',error=>errors.push(error.message));
    const start=performance.now();
    let last=start;
    const timing=stage=>{
      const now=performance.now();
      console.log(name+' world-layout '+stage+': '+Math.round(now-last)+'ms (total '+Math.round(now-start)+'ms)');
      last=now;
    };
    const button=name=>page.getByRole('button',{name,exact:true});
    const {savedWorld,assertRegionCards,assertPhoneFits,settlePhone,checkCompactViewports}=worldLayoutChecks(page,name);
    await page.goto(base);
    const dialog=page.getByRole('dialog',{name:'New game'});
    await dialog.waitFor({state:'visible'});
    await dialog.getByRole('tab',{name:'Around the world',exact:true}).click();
    await dialog.getByRole('button',{name:'Start game',exact:true}).click();
    await page.getByRole('heading',{name:'Around the world',exact:true}).waitFor();
    await button('Flat map').click();
    await button('Multiple choice').click();
    const image=page.locator('.around-the-world-question .game-flag img');
    for(let i=0;i<3;i++){
      const target=(await image.getAttribute('src')).split('/').at(-1).split('.')[0];
      await page.locator('.around-the-world-choices button[data-choice="'+target+'"]').click();
      assert.equal(await page.locator('.around-the-world-feedback-message').getAttribute('data-result'),'correct');
      await button('Next country').click();
    }
    await button('Skip country').click();
    const state=await savedWorld();
    assert.equal(state.claimed.length,3);
    assert.equal(state.mode,'choice');
    assert.equal(state.mapStyle,'flat');
    assert.ok(state.result,'viewport checks start at a reviewed round');
    // Exercise the same desktop-to-phone transition as the full journey.
    await page.setViewportSize({width:900,height:900});
    await page.waitForFunction(()=>{
      const q=document.querySelector('.around-the-world-question'),m=document.querySelector('.around-the-world-map');
      if(!q||!m||!matchMedia('(min-width:900px)').matches)return false;
      const a=q.getBoundingClientRect(),b=m.getBoundingClientRect();
      return getComputedStyle(q).display==='grid'&&getComputedStyle(m).display==='grid'&&a.width>0&&b.width>0&&a.height>0&&b.height>0&&b.left>=a.right-1;
    });
    await assertRegionCards();
    timing('real UI setup');
    await checkCompactViewports(timing);
    // Keep the narrow-to-phone resize and subsequent typing assertion, too.
    await page.setViewportSize({width:390,height:844});
    await settlePhone({width:390,height:844});
    await button('Next country').click();
    await button('Type answer').click();
    await assertPhoneFits('typed phone mode');
    assert.equal((await savedWorld()).claimed.length,3);
    assert.deepEqual(errors,[]);
    timing('return to phone and type');
    console.log('PASS '+name+' independent Around the world viewport sweep');
  }finally{await context.close();}
}
