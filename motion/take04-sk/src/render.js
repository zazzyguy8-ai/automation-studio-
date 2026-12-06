const {chromium}=require('playwright');const fs=require('fs');
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 const p=await b.newPage({viewport:{width:1080,height:1920}});
 const errs=[];p.on('pageerror',e=>errs.push(e.message));
 await p.goto('file://'+__dirname+'/index.html');
 await p.waitForFunction('window.__READY',null,{timeout:40000});
 await p.evaluate('window.__READY');
 fs.rmSync('frames',{recursive:true,force:true});fs.mkdirSync('frames');
 const NF=await p.evaluate('NF'), FPS=await p.evaluate('FPS');
 const t0=Date.now();
 for(let f=0;f<NF;f++){
   const r=await p.evaluate(f=>{try{render(f/FPS,f);return document.getElementById('c').toDataURL('image/png')}
     catch(e){return 'ERR:'+e.message}},f);
   if(r.startsWith('ERR:')){console.error('frame',f,r);process.exit(1)}
   fs.writeFileSync('frames/'+String(f).padStart(4,'0')+'.png',Buffer.from(r.split(',')[1],'base64'));
   if(f%60===0)process.stdout.write(f+'/'+NF+' ('+((Date.now()-t0)/1000).toFixed(0)+'s)\n');
 }
 if(errs.length)console.error('PAGE ERRORS',errs.slice(0,5));
 console.log('done',NF,'frames in',((Date.now()-t0)/1000).toFixed(0)+'s');
 await b.close();
})();
