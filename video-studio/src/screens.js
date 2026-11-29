import * as K from './kit.js';

const CHROME = (g,W,brand)=>{
  g.fillStyle='#FFFFFF'; g.fillRect(0,0,W,1080);
  g.fillStyle='#FF7A1A'; g.fillRect(0,0,W,150);
  g.fillStyle='#FFFFFF'; g.font='800 54px Montserrat, sans-serif';
  g.textAlign='center'; g.textBaseline='middle'; g.fillText(brand||'KAKOBUY',W/2,96);
};
const HOODIE_ICON = (g,cx,cy,s,color)=>{
  g.fillStyle=color;
  K.roundRect(g,cx-120*s,cy-125*s,240*s,250*s,40*s); g.fill();
  K.roundRect(g,cx-166*s,cy-105*s,70*s,180*s,30*s); g.fill();
  K.roundRect(g,cx+96*s,cy-105*s,70*s,180*s,30*s); g.fill();
  K.roundRect(g,cx-60*s,cy-163*s,120*s,70*s,34*s); g.fill();
  g.fillStyle='#FFFFFF'; K.roundRect(g,cx-60*s,cy+35*s,120*s,46*s,18*s); g.fill();
};

export function screenSearch(progress, brand){
  return (g,W)=>{
    CHROME(g,W,brand);
    g.fillStyle='#F1F2F4'; K.roundRect(g,34,210,W-68,110,36); g.fill();
    g.textAlign='left';
    const full='paste product link…';
    const n=Math.round(full.length*progress);
    g.font='600 38px Montserrat, sans-serif';
    g.fillStyle = progress>0 ? '#22252B' : '#9AA1AC';
    g.fillText(progress>0?full.slice(0,n):full,70,268);
    if(progress>0 && progress<1){
      g.fillStyle='#FF7A1A'; g.fillRect(74+g.measureText(full.slice(0,n)).width,236,5,62);
    }
    g.fillStyle='#F1F2F4'; K.roundRect(g,34,370,W-68,420,30); g.fill();
    g.fillStyle='#D8DCE2'; K.roundRect(g,90,420,W-180,320,24); g.fill();
    g.textAlign='center'; g.fillStyle='#C3C8D0'; g.font='700 34px Montserrat, sans-serif';
    g.fillText('searching…',W/2,860);
  };
}

export function screenProduct(p){
  // p: {name, price, cta, color, brand, highlight}
  return (g,W)=>{
    CHROME(g,W,p.brand);
    g.fillStyle='#F6F7F9'; K.roundRect(g,34,200,W-68,560,34); g.fill();
    HOODIE_ICON(g,W/2,395,1,p.color||'#2E6BE6');
    g.fillStyle='#22252B'; g.font='800 40px Montserrat, sans-serif';
    g.textAlign='center'; g.textBaseline='middle';
    g.fillText(p.name,W/2,590);
    g.fillStyle=p.highlight?'#1B9E4B':'#22252B';
    const size=K.fitText(g,p.price,W-180,92);
    g.font=`900 ${size}px Montserrat, sans-serif`;
    g.fillText(p.price,W/2,690);
    g.fillStyle='#FF7A1A'; K.roundRect(g,60,820,W-120,118,40); g.fill();
    g.fillStyle='#FFFFFF'; g.font='800 46px Montserrat, sans-serif';
    g.fillText(p.cta||'ADD TO CART',W/2,880);
  };
}

/* resale listing (Vinted / Depop style) */
export function screenListing(p){
  // p: {name, price, status, color, brand}
  return (g,W)=>{
    g.fillStyle='#FFFFFF'; g.fillRect(0,0,W,1080);
    g.fillStyle='#0B7B6B'; g.fillRect(0,0,W,150);
    g.fillStyle='#FFFFFF'; g.font='800 52px Montserrat, sans-serif';
    g.textAlign='center'; g.textBaseline='middle'; g.fillText(p.brand||'RESALE',W/2,96);
    g.fillStyle='#F3F4F6'; K.roundRect(g,34,200,W-68,520,30); g.fill();
    HOODIE_ICON(g,W/2,390,0.95,p.color||'#2E6BE6');
    g.fillStyle='#22252B'; g.font='800 40px Montserrat, sans-serif'; g.fillText(p.name,W/2,640);
    g.fillStyle='#0B7B6B'; g.font='900 86px Montserrat, sans-serif'; g.fillText(p.price,W/2,790);
    if(p.status){
      g.fillStyle='#E03131'; K.roundRect(g,80,880,W-160,112,38); g.fill();
      g.fillStyle='#FFFFFF'; g.font='900 56px Montserrat, sans-serif'; g.fillText(p.status,W/2,936);
    }
  };
}
