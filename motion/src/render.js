const {chromium}=require('playwright'); const fs=require('fs'), path=require('path');
(async()=>{
  const only=process.argv[2]?process.argv[2].split(',').map(Number):null;
  const b=await chromium.launch({args:['--no-sandbox','--font-render-hinting=none','--disable-lcd-text']});
  const VV=process.env.FMT==='v';const pg=await b.newPage({viewport:{width:VV?1080:1920,height:VV?1920:1080},deviceScaleFactor:1});
  const errs=[]; pg.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
  pg.on('pageerror',e=>errs.push('PAGEERROR: '+e.message));
  await pg.goto('file://'+path.join(__dirname,'index.html')+(process.env.FMT==='v'?'?f=v':''));
  await pg.waitForFunction('document.fonts.ready.then(()=>true)');
  await pg.waitForTimeout(400);
  const out=path.join(__dirname,VV?'framesv':'frames');
  const total=450;
  const list = only ? only : Array.from({length:total},(_,i)=>i);
  const t0=Date.now();
  for(const fr of list){
    const data=await pg.evaluate(f=>{window.__render(f);return document.getElementById('cv').toDataURL('image/png');},fr);
    fs.writeFileSync(path.join(out,String(fr).padStart(4,'0')+'.png'),Buffer.from(data.split(',')[1],'base64'));
    if(fr%60===0)process.stdout.write(`${fr} `);
  }
  console.log(`\ndone ${list.length} frames in ${((Date.now()-t0)/1000).toFixed(1)}s`);
  if(errs.length){console.log('ERRORS:');console.log(errs.slice(0,12).join('\n'));}
  await b.close();
})();
