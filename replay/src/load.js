import sizes from './sizes.json';
import { unzlibSync } from 'fflate';

// The scene is one immutable set per build. Skip the other resolution's atlases.
// Each stream is decoded once and dropped when the scene takes ownership.
const buffers = new Map();
const indexed = new Set(['motion','misc','stands','lot']);
export function discard(){
  buffers.clear();
}

async function download(base,name,signal,progress){
  const res = await fetch(base+name,{signal,credentials:'omit'});
  if(!res.ok) throw Error('Missing race data ('+name+')');
  let bytes;
  if(!res.body?.getReader){
    bytes=new Uint8Array(await res.arrayBuffer());
    progress(bytes.length);
  } else {
    const reader=res.body.getReader();
    bytes=new Uint8Array(sizes[name]);
    let offset=0;
    while(true){
      const {value,done}=await reader.read();
      if(done)break;
      bytes.set(value,offset);
      offset+=value.length;
      progress(value.length);
    }
    if(offset!==bytes.length) throw Error('Incomplete download ('+name+')');
  }
  if(bytes.length!==sizes[name])throw Error('Race version mismatch');
  return bytes;
}

export async function fetchScene(base,lite,signal,report){
  const files=Object.keys(sizes).filter(k=>!k.endsWith(lite?'-ink.webp':'-ink-lite.webp'));
  const total=files.reduce((sum,k)=>sum+sizes[k],0);
  const packed=new Map();
  let read=0, prev=-1;
  function progress(n){
    read+=n;
    const pct=Math.round(70*read/total);
    if(pct!==prev){report(pct);prev=pct}
  }
  // Start with the largest streams. This avoids waiting on a single large file
  // once all the small geometry and material tables have finished downloading.
  files.sort((a,b)=>sizes[b]-sizes[a]);
  async function next(){
    while(files.length && !signal.aborted){
      const file=files.shift();
      const data=await download(base,file,signal,progress);
      packed.set(file,data);
    }
  }
  await Promise.all(Array.from({length:5},next));
  if(signal.aborted) throw new DOMException('Closed replay','AbortError');
  discard();
  for(const [name,data] of packed)buffers.set(name,data);
}

function pop(name){
  const data=buffers.get(name);
  if(!data)throw Error('Missing stream '+name);
  buffers.delete(name);
  return data;
}

export function take(name){
  const data=pop(name+'.bin');
  if(indexed.has(name)){
    const n=new DataView(data.buffer).getUint32(0,true);
    const header=JSON.parse(new TextDecoder().decode(unzlibSync(data.subarray(4,n+4))));
    header[name==='motion'?'poses':'block']=data.subarray(4+n);
    return header;
  }
  if(name.endsWith('-stock'))return {lut:unzlibSync(data)};
  if(name==='grade')return {bytes:data};
  return {geometry:data};
}
export async function imageData(name){
  const image=new Image();
  const url=URL.createObjectURL(new Blob([pop(name+'.webp')],{type:'image/webp'}));
  try{
    image.decoding='async';
    image.src=url;
    await image.decode();
    return image;
  }finally{URL.revokeObjectURL(url)}
}
