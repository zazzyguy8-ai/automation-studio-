const {chromium}=require('playwright'); const fs=require('fs'), path=require('path');
(async()=>{
  const only=process.argv[2]?process.argv[2].split(',').map(Number):null;
  const b=await chromium.launch({args:['--no-sandbox','--font-render-hinting=none','--disable-lcd-text']});
  const pg=await b.newPage({viewport:{width:1080,height:1920},deviceScaleFactor:1});
  const errs=[]; pg.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
  pg.on('pageerror',e=>errs.push('PAGEERROR: '+e.message));
  await pg.goto('file://'+path.join(__dirname,'index.html'));
  await pg.waitForFunction('document.fonts.ready.then(()=>true)'); await pg.waitForTimeout(400);
  const out=path.join(__dirname,'frames'); const list = only||Array.from({length:450},(_,i)=>i);
  const t0=Date.now();
  for(const fr of list){
    const data=await pg.evaluate(f=>{window.__render(f);return document.getElementById('cv').toDataURL('image/png');},fr);
    fs.writeFileSync(path.join(out,String(fr).padStart(4,'0')+'.png'),Buffer.from(data.split(',')[1],'base64'));
    if(fr%60===0)process.stdout.write(fr+' ');
  }
  console.log(`\ndone ${list.length} in ${((Date.now()-t0)/1000).toFixed(1)}s`);
  if(errs.length)console.log('ERRORS:\n'+errs.slice(0,10).join('\n'));
  await b.close();
})();
