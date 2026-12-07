const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const FPS=60, DUR=32.15, N=Math.round(DUR*FPS);
  const out='frames'; if(fs.existsSync(out)) fs.rmSync(out,{recursive:true}); fs.mkdirSync(out);
  const b = await chromium.launch({args:['--no-sandbox','--font-render-hinting=none',
    '--force-color-profile=srgb','--disable-lcd-text','--hide-scrollbars']});
  const p = await b.newPage({viewport:{width:1080,height:1920},deviceScaleFactor:1});
  await p.goto('file://'+__dirname+'/index.html');
  await p.waitForFunction('window.__ready===true');
  await p.evaluate(()=>document.fonts.ready);
  const t0=Date.now();
  for(let i=0;i<N;i++){
    await p.evaluate(x=>window.seek(x), i/FPS);
    await p.screenshot({path:`${out}/f_${String(i).padStart(5,'0')}.jpg`,type:'jpeg',quality:95});
    if(i%120===0) console.log(i+'/'+N+'  '+((Date.now()-t0)/1000).toFixed(1)+'s');
  }
  console.log('done '+((Date.now()-t0)/1000).toFixed(1)+'s');
  await b.close();
})();
