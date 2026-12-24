'use strict';
(()=>{
 const form=document.querySelector('#unlock'),status=document.querySelector('#status'),button=document.querySelector('#submit'),input=document.querySelector('#password');
 const decode=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
 const asText=new TextDecoder('utf-8',{fatal:true});
 const mime=path=>path.endsWith('.html')?'text/html;charset=utf-8':path.endsWith('.js')?'text/javascript;charset=utf-8':path.endsWith('.css')?'text/css;charset=utf-8':path.endsWith('.svg')?'image/svg+xml':path.endsWith('.pdf')?'application/pdf':path.endsWith('.docx')?'application/vnd.openxmlformats-officedocument.wordprocessingml.document':path.endsWith('.doc')?'application/msword':path.endsWith('.md')?'text/markdown;charset=utf-8':'application/octet-stream';
 async function get(url){const r=await fetch(url,{cache:'no-store'});if(!r.ok)throw new Error('下载加密文件失败，请检查网络后重试。');return r}
 async function unlock(password){
  if(!globalThis.crypto?.subtle)throw new Error('浏览器不支持安全解密，请使用新版浏览器通过 HTTPS 打开。');
  const manifest=await (await get('locked/manifest.json')).json();
  if(manifest.version!==1||manifest.iterations!==600000||!Array.isArray(manifest.parts)||manifest.parts.length>32||manifest.parts.length<1)throw new Error('加密文件格式无效。');
  const material=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveKey']);
  const key=await crypto.subtle.deriveKey({name:'PBKDF2',salt:decode(manifest.salt),iterations:manifest.iterations,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['decrypt']);
  const chunks=[];
  for(let i=0;i<manifest.parts.length;i++){
   status.textContent=`正在下载并解密 ${i+1} / ${manifest.parts.length}…`;
   const part=manifest.parts[i];if(part!==String(i).padStart(2,'0')+'.bin')throw new Error('加密文件清单无效。');
   const encrypted=new Uint8Array(await (await get('locked/'+part)).arrayBuffer());
   try {chunks.push(await crypto.subtle.decrypt({name:'AES-GCM',iv:encrypted.subarray(0,12),additionalData:new TextEncoder().encode('writing-review:v1:'+String(i).padStart(2,'0'))},key,encrypted.subarray(12)))}
   catch{throw new Error('密码不正确，或加密文件已损坏。')}
  }
  status.textContent='正在打开本地资料，请稍候…';
  if(!globalThis.DecompressionStream)throw new Error('浏览器不支持解压，请使用新版 Chrome、Edge 或 Safari。');
  const stream=new Blob(chunks).stream().pipeThrough(new DecompressionStream('gzip'));
  const plain=new Uint8Array(await new Response(stream).arrayBuffer());
  const view=new DataView(plain.buffer,plain.byteOffset,plain.byteLength),headerLen=view.getUint32(0,false);
  if(headerLen>1000000||headerLen<2)throw new Error('资料索引损坏。');
  const header=JSON.parse(asText.decode(plain.subarray(4,4+headerLen))),offset=4+headerLen,urls=new Map(),text=new Map();
  for(const file of header.files){
   if(typeof file.path!=='string'||!Number.isSafeInteger(file.offset)||!Number.isSafeInteger(file.length)||file.offset<0||file.length<0||offset+file.offset+file.length>plain.byteLength)throw new Error('资料范围无效。');
   const part=plain.subarray(offset+file.offset,offset+file.offset+file.length);
   if(file.path==='index.html'||file.path==='app.js')text.set(file.path,asText.decode(part));
   else urls.set(file.path,URL.createObjectURL(new Blob([part],{type:mime(file.path)})));
  }
  const app=text.get('app.js');if(!app)throw new Error('站点脚本不存在。');
  // Give blob downloads their original names rather than the random object-URL identifier.
  const modifiedApp=app.replace('href="${encodeURI(doc.path)}" download>下载完整笔记','href="${encodeURI(doc.path)}" download="${esc(doc.name)}">下载完整笔记').replaceAll('href="${encodeURI(d.path)}" download>下载原件','href="${encodeURI(d.path)}" download="${esc(d.name)}">下载原件').replaceAll('href="${encodeURI(d.path)}" download>下载</a>','href="${encodeURI(d.path)}" download="${esc(d.name)}">下载</a>');
  urls.set('app.js',URL.createObjectURL(new Blob([modifiedApp],{type:'text/javascript;charset=utf-8'})));
  const source=text.get('index.html');if(!source)throw new Error('站点页面不存在。');
  const doc=new DOMParser().parseFromString(source,'text/html');
  const dataScript=Array.from(doc.scripts).find(s=>!s.src&&s.textContent.includes('window.REVIEW_DATA = '));
  const match=dataScript?.textContent.match(/^\s*window\.REVIEW_DATA = ([\s\S]*?);\s*$/);if(!match)throw new Error('站点资料不存在。');
  const data=JSON.parse(match[1]);for(const item of data.documents){if(item.path){const url=urls.get(item.path);if(!url)throw new Error('资料文件缺失。');item.path=url}}
  dataScript.textContent='window.REVIEW_DATA = '+JSON.stringify(data).replace(/</g,'\\u003c')+';';
  for(const el of doc.querySelectorAll('script[src],link[href],img[src]')){
   const attr=el.hasAttribute('src')?'src':'href',original=el.getAttribute(attr);
   if(urls.has(original))el.setAttribute(attr,urls.get(original));
  }
  document.open();document.write('<!doctype html>'+doc.documentElement.outerHTML);document.close();
 }
 form.addEventListener('submit',async e=>{e.preventDefault();button.disabled=true;input.disabled=true;status.textContent='正在验证密码…';try{await unlock(input.value)}catch(err){status.textContent=err.message||'打开失败，请稍后重试。';input.value='';input.disabled=false;button.disabled=false;input.focus()}});
 button.disabled=false;button.textContent='解锁内容 →';
})();
