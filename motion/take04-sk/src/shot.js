const {chromium}=require('playwright');const fs=require('fs');
(async()=>{
 const times=process.argv.slice(2).map(Number);
 const b=await chromium.launch({args:['--no-sandbox']});
 const p=await b.newPage({viewport:{width:1080,height:1920}});
 const errs=[];p.on('pageerror',e=>errs.push('PAGEERR '+e.message));
 p.on('console',m=>{if(m.type()==='error')errs.push('CONSOLE '+m.text())});
 await p.goto('file://'+__dirname+'/index.html');
 await p.waitForFunction('window.__READY',null,{timeout:30000});
 await p.evaluate('window.__READY');
 fs.mkdirSync('shots',{recursive:true});
 for(const t of times){
   const r=await p.evaluate(t=>{try{render(t,Math.round(t*30));return 'ok'}catch(e){return 'ERR '+e.message}},t);
   if(r!=='ok')errs.push('t='+t+' '+r);
   const d=await p.evaluate(()=>document.getElementById('c').toDataURL('image/png'));
   fs.writeFileSync('shots/t'+t.toFixed(2).replace('.','_')+'.png',Buffer.from(d.split(',')[1],'base64'));
 }
 console.log(errs.length?errs.join('\n'):'clean');
 await b.close();
})();
