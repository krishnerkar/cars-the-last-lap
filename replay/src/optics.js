import aperture from './optics.json';
import {mix,right,clamp} from './race.js';
export function settings(view,f){
  if(view==='lens'||view==='director'){
    const a=aperture[right(aperture,f,0)];
    const t=clamp((f-a[0]+.419)/(a[1]-a[0]+.838),0,1);
    const i=Math.min(f,a[1])-a[0],j=Math.floor(i);
    return {speed:mix(a[2],a[3],t),comp:mix(a[4],a[5],t),
      stop:a.length===7?a[6]:mix(a[6+j],a[7+j]??a[6+j],i-j)};
  }
  return {speed:.405,comp:0,stop:view==='fpv'?11:view==='drone'?0:view==='chase'?6.711:6.4};
}
