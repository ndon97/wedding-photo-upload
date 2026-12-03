'use client';
import { ChangeEvent, DragEvent, useEffect, useRef, useState } from 'react';

type Upload = { id: string; file: File; progress: number; state: 'queued'|'uploading'|'done'|'error'; error?: string };
const CHUNK = 4 * 1024 * 1024;
const prettySize = (n: number) => n < 1024*1024 ? `${Math.max(1,Math.round(n/1024))} KB` : `${(n/1024/1024).toFixed(1)} MB`;

export default function Home() {
 const input = useRef<HTMLInputElement>(null); const [items,setItems]=useState<Upload[]>([]); const [enabled,setEnabled]=useState(true); const [busy,setBusy]=useState(false); const [drag,setDrag]=useState(false);
 useEffect(()=>{fetch('/api/status').then(r=>r.json()).then(d=>setEnabled(d.enabled)).catch(()=>{});},[]);
 function add(files: FileList | File[]) { const arr=Array.from(files); setItems(prev=>[...prev,...arr.map(file=>({id:crypto.randomUUID(),file,progress:0,state:'queued' as const}))]); }
 function picked(e:ChangeEvent<HTMLInputElement>){if(e.target.files)add(e.target.files);e.target.value='';}
 function drop(e:DragEvent){e.preventDefault();setDrag(false);add(e.dataTransfer.files);}
 function change(id:string, patch:Partial<Upload>){setItems(prev=>prev.map(x=>x.id===id?{...x,...patch}:x));}
 async function upload(item:Upload){
  let uploadUrl='';
  try {
   const init=await fetch('/api/upload-session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:item.file.name,type:item.file.type,size:item.file.size})});
   const data=await init.json(); if(!init.ok)throw new Error(data.error||'Could not start upload.');
   uploadUrl=data.uploadUrl;
   let offset=0;
   while(offset<item.file.size){const end=Math.min(offset+CHUNK,item.file.size);const blob=item.file.slice(offset,end);
    let result:{complete:boolean;offset?:number;error?:string}|undefined;
    try{
     const direct=await fetch(data.uploadUrl,{method:'PUT',headers:{'Content-Range':`bytes ${offset}-${end-1}/${item.file.size}`,'Content-Type':item.file.type},body:blob});
     if(direct.ok)result={complete:true};
     else if(direct.status===308){const range=direct.headers.get('Range');result={complete:false,offset:range?Number(range.split('-').pop())+1:0};}
    }catch{ /* Drive may accept the bytes but hide its response from the browser. */ }
    if(!result){
     const check=await fetch('/api/verify-upload',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({uploadUrl,size:item.file.size})});
     if(check.ok)result=await check.json();
    }
    if(!result||(!result.complete&&(!Number.isSafeInteger(result.offset)||result.offset! <= offset))){
     const response=await fetch('/api/upload-chunk',{method:'POST',headers:{'Content-Range':`bytes ${offset}-${end-1}/${item.file.size}`,'Content-Type':item.file.type,'X-Upload-Url':data.uploadUrl},body:blob});
     result=await response.json();
     if(!response.ok)throw new Error(result?.error||`Upload failed (${response.status}).`);
    }
    if(!result)throw new Error('Could not confirm this upload. Please retry the file.');
    if(result.complete){change(item.id,{progress:100,state:'done'});return;}
    if(!Number.isSafeInteger(result.offset)||result.offset! <= offset)throw new Error('Upload stopped making progress. Please retry the file.');
    offset=result.offset!;change(item.id,{progress:Math.round(offset/item.file.size*100)});
   }
  }catch(e){
   // Google may finish the upload but omit CORS headers on its final response.
   // Verify the resumable session server-side before showing a failure/retry.
   if(uploadUrl){
    try{const check=await fetch('/api/verify-upload',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({uploadUrl,size:item.file.size})});const result=await check.json();if(check.ok&&result.complete){change(item.id,{state:'done',progress:100});return;}}catch{}
   }
   change(item.id,{state:'error',error:e instanceof Error?e.message:'Upload failed.'});
  }
 }
 async function send(){if(busy)return;setBusy(true);const pending=items.filter(i=>i.state==='queued'||i.state==='error');let next=0;await Promise.all(Array.from({length:Math.min(3,pending.length)},async()=>{while(next<pending.length){const item=pending[next++];change(item.id,{state:'uploading',error:undefined});await upload(item);}}));setBusy(false);}
 return <main className="page"><header><span className="eyebrow">A day to remember</span><h1>Jaz <i>&</i> Nip</h1><p className="date">05.12.2026</p><div className="rule"><span>✦</span></div><h2>Memories through your eyes</h2><p className="intro">Share your favourite moments from our wedding weekend.</p></header>
 <section className={`dropzone ${drag?'drag':''}`} onDragOver={e=>{e.preventDefault();setDrag(true)}} onDragLeave={()=>setDrag(false)} onDrop={drop}>
 {!enabled?<><p className="closed">Our photo collection is now closed. Thank you!</p></>:<><div className="camera">✧</div><p className="drop-title">Your moments, big and small</p><p className="muted">Choose photos and videos from your camera roll</p><button className="secondary" onClick={()=>input.current?.click()}>Select photos &amp; videos</button><p className="desktop-hint">or drag and drop files here</p><input ref={input} type="file" accept="image/*,video/*" multiple onChange={picked} hidden/></>}
 </section>
 {items.length>0&&<section className="files"><div className="list-head"><h3>Selected memories <span>{items.length}</span></h3><button className="clear" onClick={()=>setItems(items.filter(i=>i.state==='uploading'||i.state==='done'))}>Clear list</button></div>{items.map(i=><div className="file" key={i.id}><div className="file-icon">{i.file.type.startsWith('video')?'▶':'✧'}</div><div className="file-info"><div className="file-top"><span className="file-name">{i.file.name}</span><span className="file-size">{prettySize(i.file.size)}</span></div>{i.state==='uploading'?<><div className="track"><span style={{width:`${i.progress}%`}}/></div><small>Uploading · {i.progress}%</small></>:i.state==='done'?<small className="success">Uploaded successfully</small>:i.state==='error'?<small className="error">{i.error}</small>:<small>Ready to upload</small>}</div>{i.state!=='uploading'&&i.state!=='done'&&<button className="remove" aria-label={`Remove ${i.file.name}`} onClick={()=>setItems(items.filter(x=>x.id!==i.id))}>×</button>}</div>)}
 <button className="primary" disabled={busy||!enabled||!items.some(i=>i.state==='queued'||i.state==='error')} onClick={send}>{busy?'Uploading your memories…':'Upload memories'}</button></section>}
 {items.length>0&&items.every(i=>i.state==='done')&&<p className="thanks">Thank you for helping us capture memories we’ll treasure forever!</p>}
 <footer>No account or app required <span>·</span> With love, Jaz &amp; Nip</footer></main>
}
