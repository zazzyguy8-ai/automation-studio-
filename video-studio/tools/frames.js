/* render every frame of a plan to PNG */
const { chromium } = require('playwright');
const http=require('http'), fs=require('fs'), path=require('path');
const SRC=path.join(__dirname,'..','src');
const planPath=path.resolve(process.argv[2]);
const outDir=path.resolve(process.argv[3]);
const FPS=Number(process.argv[4]||30);
const from=process.argv[5]?Number(process.argv[5]):null, to=process.argv[6]?Number(process.argv[6]):null;
const T={'.html':'text/html','.js':'text/javascript','.json':'application/json','.png':'image/png'};
const srv=http.createServer((q,res)=>{
  const u=decodeURIComponent(q.url.split('?')[0]);
  const f = u.startsWith('/plan.json') ? planPath : path.join(SRC,u);
  fs.readFile(f,(e,b)=>{ if(e){res.writeHead(404);res.end();}
    else {res.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});res.end(b);} });
});
(async()=>{
  if(from===null){ fs.rmSync(outDir,{recursive:true,force:true}); }
  fs.mkdirSync(outDir,{recursive:true});
  await new Promise(r=>srv.listen(8099,r));
  const b=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--no-sandbox']});
  const p=await b.newPage({viewport:{width:720,height:1280},deviceScaleFactor:1});
  const errs=[]; p.on('pageerror',e=>{errs.push(e.message);console.log('PAGEERR',e.message);});
  await p.goto('http://localhost:8099/render.html?plan=/plan.json',{waitUntil:'load'});
  await p.waitForFunction(()=>window.__ready===true,null,{timeout:60000});
  const total=await p.evaluate(()=>window.TOTAL);
  const n=Math.round(total*FPS);
  const i0=from===null?0:Math.round(from*FPS), i1=to===null?n:Math.round(to*FPS);
  const t0=Date.now();
  for(let i=i0;i<i1;i++){
    await p.evaluate(t=>window.renderFrame(t), i/FPS);
    await p.screenshot({path:path.join(outDir,`f_${String(i).padStart(5,'0')}.png`)});
    if(i%200===0) process.stdout.write(`  ${i}/${n}\n`);
  }
  console.log(`frames: ${i1-i0} in ${((Date.now()-t0)/1000).toFixed(0)}s`);
  await b.close(); srv.close();
  if(errs.length) process.exit(2);
})().catch(e=>{console.log('ERR',e.message);process.exit(1)});
