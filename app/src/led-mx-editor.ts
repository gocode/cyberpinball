import * as path from 'node:path';
import { t } from '@cyberpinball/core';

interface Options {
  enabled:boolean; speed:number; loop:boolean; seconds:number; fade:number; selected:string;
}
interface Model extends Options {
  grid?:{width:number;height:number}; title:string; missing:number; total:number;
  names:{id:string;name:string;n:number}[];
}
interface Reply extends Options { name:string; rgb?:string; original?:string }

// Cette fonction autonome s'exécute dans le bac à sable Chromium. Pas de Node ni de pont IPC générique.
export function panel(m:Model, labels:string[]) {
  const el = <T extends HTMLElement>(id:string) => document.getElementById(id) as T;
  const select = (id:string) => el<HTMLSelectElement>(id);
  const input = (id:string) => el<HTMLInputElement>(id);
  const text = (id:string,v:string) => el(id).textContent=v;
  const grid = m.grid, list = select('list'), canvas=el<HTMLCanvasElement>('preview');
  const g=canvas.getContext('2d')!;
  const fallback=labels[0]!;
  text('title',m.title || labels[1]!);
  text('meta',(grid ? grid.width+' × '+grid.height : labels[2]!)+'   ·   '+m.names.length+' '+labels[3]!+'   ·   '+(m.total-m.missing)+' / '+m.total+'   ·   '+m.missing+' '+labels[4]!);
  text('use',labels[5]!);
  text('repeat',labels[6]!);
  text('speedCaption',labels[7]!);
  text('delayCaption',labels[8]!);
  text('fadeCaption',labels[9]!);
  text('save',labels[10]!);
  text('cancel',labels[11]!);
  text('remove',labels[12]!);
  text('import',labels[13]!);
  text('global',labels[14]!);
  input('search').placeholder=labels[15]!;
  input('enabled').checked=m.enabled;
  input('loop').checked=m.loop;
  for (const [id,values,unit] of [['speed',[0.5,0.75,1,1.25,1.5,2],'×'],['seconds',[0,5,10,20,30,60,120],' s'],['fade',[0,150,300,500],' ms']] as const) {
    for(const n of values) select(id).add(new Option(n ? n+unit : '—',String(n)));
    select(id).value=String(m[id]);
  }
  el('remove').hidden=el('import').hidden=!m.title;
  el<HTMLButtonElement>('import').disabled=!grid;
  let selected=m.selected, name='', original:string|undefined, rgb:string|undefined;
  const queue:({load:string}|{save:Reply}|{cancel:true})[]=[];
  let wake:(()=>void)|undefined;
  function send(x:typeof queue[number]) {queue.push(x);wake?.();}
  let raf=0;
  function show(bytes:Uint8Array) {
    cancelAnimationFrame(raf);
    const v=new DataView(bytes.buffer as ArrayBuffer,bytes.byteOffset,bytes.length);
    const w=canvas.width=v.getUint16(0,true),h=canvas.height=v.getUint16(2,true);
    const n=v.getUint32(4,true), stride=4+w*h*3;
    if (!n || n>4096 || 8+n*stride!==bytes.length || w*h>32768) throw Error();
    const ends:number[]=[];let total=0;
    for(let i=0;i<n;i++) ends.push(total+=v.getUint32(8+i*stride,true));
    text('info',w+' × '+h+'   ·   '+n+' '+(n>1 ? labels[16]! : labels[16]!.replace(/s$/,''))+'   ·   '+(total/1000).toFixed(2)+' s');
    const start=performance.now(), img=g.createImageData(w,h);
    let last=-1;
    function draw(now:number) {
      const ms=(now-start)*Number(select('speed').value);
      const i=ends.findIndex(t=>t>(input('loop').checked ? ms%total : Math.min(total-1,ms)));
      if(i!==last && i>=0) {
        let p=12+i*stride;
        for(let j=0;j<img.data.length;j+=4){
          img.data[j]=bytes[p++]!;img.data[j+1]=bytes[p++]!;img.data[j+2]=bytes[p++]!;img.data[j+3]=255;
        }
        g.putImageData(img,0,0);last=i;
      }
      if(n>1)raf=requestAnimationFrame(draw);
    }
    draw(start);
  }
  function choose(id:string) {
    selected=id;rgb=original=undefined;
    cancelAnimationFrame(raf);g.clearRect(0,0,canvas.width,canvas.height);
    text('info',id ? '…' : fallback);
    if(id)send({load:id});
  }
  m.names.sort((a,b)=>a.name.localeCompare(b.name));
  function filter() {
    const q=input('search').value.toLowerCase();
    list.replaceChildren(new Option(fallback,''));
    for(const x of m.names) if(x.name.toLowerCase().includes(q))
      list.add(new Option((x.n>1?'▶  ':'•  ')+x.name+'   ·   '+x.n,x.id));
    list.value=selected;
  }
  list.onchange=()=>choose(list.value);
  input('search').oninput=filter;
  el('remove').onclick=()=>{choose('');filter();};
  el('cancel').onclick=()=>send({cancel:true});
  document.onkeydown=e=>{if(e.key==='Escape')send({cancel:true});};
  el('save').onclick=()=>send({save:{name,selected,rgb,original,enabled:input('enabled').checked,
    loop:input('loop').checked,speed:Number(select('speed').value),seconds:Number(select('seconds').value),fade:Number(select('fade').value)}});
  el('import').onclick=()=>input('file').click();
  function encode(b:Uint8Array){
    let s='';for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode(...b.subarray(i,i+8192));return btoa(s);
  }
  const error=()=>text('info',labels[17]!);
  input('file').onchange=async()=>{
    const file=input('file').files?.[0]; if(!file || !grid)return;
    input('file').value='';
    const {width:w,height:h}=grid;
    text('info',labels[18]!);
    const save=el<HTMLButtonElement>('save');
    save.disabled=list.disabled=el<HTMLButtonElement>('remove').disabled=el<HTMLButtonElement>('import').disabled=true;
    try {
      if(file.size>16777216 || !['image/png','image/gif'].includes(file.type))throw Error();
      const data=await file.arrayBuffer();
      const decoder=new ImageDecoder({type:file.type,data});
      try {
        await decoder.tracks.ready;
        const n=decoder.tracks.selectedTrack!.frameCount;
        const stride=4+w*h*3;
        if(!n || n>4096 || n*stride+8>12582912)throw Error();
        const bytes=new Uint8Array(8+stride*n), dv=new DataView(bytes.buffer);
        dv.setUint16(0,w,true);dv.setUint16(2,h,true);dv.setUint32(4,n,true);
        const c=document.createElement('canvas');c.width=w;c.height=h;
        const ctx=c.getContext('2d',{willReadFrequently:true})!;
        for(let i=0;i<n;i++){
          const {image}=await decoder.decode({frameIndex:i});
          try {
            const iw=image.displayWidth,ih=image.displayHeight;
            if(iw*ih>8388608 || iw*ih*n>300000000)throw Error();
            const scale=Math.min(w/iw,h/ih), dw=Math.max(1,Math.round(iw*scale)),dh=Math.max(1,Math.round(ih*scale));
            ctx.fillStyle='black';ctx.fillRect(0,0,w,h);
            ctx.imageSmoothingEnabled=scale<1;ctx.imageSmoothingQuality='high';
            ctx.drawImage(image,Math.floor((w-dw)/2),Math.floor((h-dh)/2),dw,dh);
            const px=ctx.getImageData(0,0,w,h).data;
            let p=8+i*stride;
            const ms=n===1 ? 1000 : Math.round((image.duration || 100000)/1000);
            dv.setUint32(p,ms,true);p+=4;
            let jump=0;
            for(let j=0;j<px.length;j++)if(j%4!==3){
              bytes[p]=px[j]!;if(i)jump+=Math.abs(bytes[p]!-bytes[p-stride]!);p++;
            }
            if(ms<230 && jump>w*h*3*45) for(let j=p-w*h*3;j<p;j++)bytes[j]=(bytes[j]!+bytes[j-stride]!)>>1;
          } finally {image.close();}
        }
        show(bytes);selected='';list.selectedIndex=-1;name=file.name;rgb=encode(bytes);original=encode(new Uint8Array(data));
        text('info',file.name+'   ·   '+el('info').textContent);
      } finally {decoder.close();}
    } catch {error();} finally {save.disabled=list.disabled=el<HTMLButtonElement>('remove').disabled=el<HTMLButtonElement>('import').disabled=false;}
  };
  filter();choose(selected);
  return async(id:string,b64:string)=>{
    if(id && id===selected && !rgb){
      try {show(Uint8Array.from(atob(b64),x=>x.charCodeAt(0)));}catch{error();}
    }
    if(!queue.length)await new Promise<void>(resolve=>{wake=resolve;});
    return queue.shift();
  };
}

export async function editor(model:Model,load:(id:string)=>Promise<Buffer>):Promise<Reply|undefined>{
  const {BrowserWindow} = require('electron') as typeof import('electron');
  const labels=[
    t('Rendu natif'),
    t('Animations MX personnalisées'),
    t('Matrice non détectée'),
    t('médias'),
    t('sans MX'),
    t('Activer les MX'),
    t('En boucle'),
    t('Vitesse'),
    t('Retour à l’ambiance'),
    t('Fondu entrant'),
    t('Enregistrer'),
    t('Annuler'),
    t('Retirer de la table'),
    t('Importer GIF / PNG'),
    t('Réglages communs à toutes les tables'),
    t('Rechercher dans la bibliothèque locale'),
    t('images'),
    t('Fichier illisible, trop volumineux ou incompatible'),
    t('Lecture du fichier…'),
  ];
  const parent=BrowserWindow.getFocusedWindow();
  const {createWindow}=require('./offscreen') as typeof import('./offscreen');
  const win=createWindow({width:840,height:830,skipTaskbar:true,show:false,autoHideMenuBar:true,backgroundColor:'#09131d',
    ...(parent?{parent,modal:true}:{}),webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false}});
  const wc=win.webContents;
  wc.setWindowOpenHandler(()=>({action:'deny'}));
  wc.on('will-navigate',e=>e.preventDefault());
  try {
    await win.loadFile(path.join(__dirname,'../renderer/led-mx.html'));
    await wc.executeJavaScript('window.nextMx=('+panel.toString()+')('+JSON.stringify(model)+','+JSON.stringify(labels)+');void 0');
    win.show();
    let id='',data='';
    while(!win.isDestroyed()){
      const event=await wc.executeJavaScript('window.nextMx('+JSON.stringify(id)+','+JSON.stringify(data)+')');
      if(!event?.load)return event?.save;
      id=event.load;
      data=await load(id).then(x=>x.toString('base64'),()=>'');
    }
  } catch(e){if(!win.isDestroyed())throw e;}
  finally {if(!win.isDestroyed())win.close();}
}
