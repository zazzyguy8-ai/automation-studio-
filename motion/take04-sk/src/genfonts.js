const fs=require('fs');
const LAT="U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD";
const EXT="U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C4,U+2113,U+2C60-2C7F,U+A720-A7FF";
const face=(name,file,range,fvs,style)=>
  "@font-face{font-family:'"+name+"';src:url(fonts/"+file+") format('woff2');"+
  "unicode-range:"+range+";"+(style||"")+
  (fvs?"font-variation-settings:"+fvs+";":"")+"font-display:block;}";
const o=[];
const NW=32,WMIN=62,WMAX=125;
for(let i=0;i<NW;i++){
  const w=(WMIN+(WMAX-WMIN)*i/(NW-1)).toFixed(2);
  const fvs='"wdth" '+w+',"wght" 900';
  o.push(face('A'+i,'archivo-lat.woff2',LAT,fvs,'font-weight:900;'));
  o.push(face('A'+i,'archivo-ext.woff2',EXT,fvs,'font-weight:900;'));
}
for(let i=0;i<8;i++){
  const w=(80+(125-80)*i/7).toFixed(2);
  const fvs='"wdth" '+w+',"wght" 520';
  o.push(face('B'+i,'archivo-lat.woff2',LAT,fvs,'font-weight:520;'));
  o.push(face('B'+i,'archivo-ext.woff2',EXT,fvs,'font-weight:520;'));
}
o.push(face('M','jbm-lat.woff2',LAT,'"wght" 400','font-weight:400;'));
o.push(face('M','jbm-ext.woff2',EXT,'"wght" 400','font-weight:400;'));
o.push(face('MM','jbm-lat.woff2',LAT,'"wght" 500','font-weight:500;'));
o.push(face('MM','jbm-ext.woff2',EXT,'"wght" 500','font-weight:500;'));
o.push(face('PF','pf-lat.woff2',LAT,'"wght" 500','font-style:italic;font-weight:500;'));
o.push(face('PF','pf-ext.woff2',EXT,'"wght" 500','font-style:italic;font-weight:500;'));
fs.writeFileSync('fonts.css',o.join("\n")+"\n");
console.log('rules',o.length);
