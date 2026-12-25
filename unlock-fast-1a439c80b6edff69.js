'use strict';
(()=>{
 const cfg={"salt":"qkLmC2PcK6J9wk4gJrrkNw==","base":"fast/1a439c80b6edff69/"}, form=document.querySelector('#unlock'),status=document.querySelector('#status'),button=document.querySelector('#submit'),input=document.querySelector('#password');
 const decode=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)),utf=new TextDecoder('utf-8',{fatal:true});
 const mime=p=>p.endsWith('.html')?'text/html;charset=utf-8':p.endsWith('.js')?'text/javascript;charset=utf-8':p.endsWith('.css')?'text/css;charset=utf-8':p.endsWith('.svg')?'image/svg+xml':p.endsWith('.pdf')?'application/pdf':p.endsWith('.docx')?'application/vnd.openxmlformats-officedocument.wordprocessingml.document':p.endsWith('.doc')?'application/msword':p.endsWith('.md')?'text/markdown;charset=utf-8':'application/octet-stream';
 async function get(url){const r=await fetch(url,{cache:'force-cache'});if(!r.ok)throw Error('下载加密文件失败，请检查网络后重试。');return new Uint8Array(await r.arrayBuffer())}
 async function unpack(bytes){if(!globalThis.DecompressionStream)throw Error('浏览器不支持解压，请使用新版 Chrome、Edge 或 Safari。');return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())}
 async function decrypt(key,path,aad){const enc=await get(path);if(enc.byteLength<29)throw Error('加密文件不完整。');return await crypto.subtle.decrypt({name:'AES-GCM',iv:enc.subarray(0,12),additionalData:new TextEncoder().encode(aad)},key,enc.subarray(12))}
 async function unlock(password){
  if(!globalThis.crypto?.subtle)throw Error('浏览器不支持安全解密，请使用新版浏览器通过 HTTPS 打开。');
  status.textContent='正在验证密码…';
  const material=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveKey']);
  const key=await crypto.subtle.deriveKey({name:'PBKDF2',salt:decode(cfg.salt),iterations:600000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['decrypt']);
  status.textContent='正在下载题库…';let plain;
  try{plain=await unpack(await decrypt(key,cfg.base+'core.bin','writing-review:v2:core'))}catch(err){if(err.name==='OperationError')throw Error('密码不正确，或加密文件已损坏。');throw err}
  const view=new DataView(plain.buffer,plain.byteOffset,plain.byteLength),len=view.getUint32(0,false);if(len<2||len>1000000)throw Error('资料索引损坏。');
  const head=JSON.parse(utf.decode(plain.subarray(4,4+len))),off=4+len,urls=new Map(),text=new Map();
  for(const file of head.files){if(typeof file.path!=='string'||!Number.isSafeInteger(file.offset)||!Number.isSafeInteger(file.length)||file.offset<0||file.length<0||off+file.offset+file.length>plain.length)throw Error('资料范围无效。');const bytes=plain.subarray(off+file.offset,off+file.offset+file.length);if(file.path==='index.html'||file.path==='app.js')text.set(file.path,utf.decode(bytes));else urls.set(file.path,URL.createObjectURL(new Blob([bytes],{type:mime(file.path)})))}
  const assets=head.assets,cache=new Map();
  window.resolveReviewAsset=function(path){
   if(cache.has(path))return cache.get(path);
   const spec=assets[path];if(!spec||!Number.isSafeInteger(spec.i)||!/^asset-\d{2}\.bin$/.test(spec.file))return Promise.reject(Error('文档不存在。'));
   const promise=(async()=>{const data=await unpack(await decrypt(key,cfg.base+spec.file,'writing-review:v2:asset:'+spec.i));return URL.createObjectURL(new Blob([data],{type:mime(path)}))})();
   cache.set(path,promise);promise.catch(()=>cache.delete(path));return promise;
  };
  const app=text.get('app.js'),source=text.get('index.html');if(!app||!source)throw Error('站点脚本或页面不存在。');
  urls.set('app.js',URL.createObjectURL(new Blob([app],{type:'text/javascript;charset=utf-8'})));
  const doc=new DOMParser().parseFromString(source,'text/html');
  const dataScript=Array.from(doc.scripts).find(s=>!s.src&&s.textContent.includes('window.REVIEW_DATA = '));
  const match=dataScript?.textContent.match(/^\s*window\.REVIEW_DATA = ([\s\S]*?);\s*$/);if(!match)throw Error('站点资料不存在。');
  const data=JSON.parse(match[1]);for(const item of data.documents)if(item.path&&!assets[item.path])throw Error('资料文件缺失。');
  dataScript.textContent='window.REVIEW_DATA = '+JSON.stringify(data).replace(/</g,'\\u003c')+';';
  for(const el of doc.querySelectorAll('script[src],link[href],img[src]')){const attr=el.hasAttribute('src')?'src':'href',original=el.getAttribute(attr);if(urls.has(original))el.setAttribute(attr,urls.get(original))}
  document.open();document.write('<!doctype html>'+doc.documentElement.outerHTML);document.close();
 }
 form.addEventListener('submit',async e=>{e.preventDefault();button.disabled=true;input.disabled=true;status.textContent='正在验证密码…';try{await unlock(input.value)}catch(err){status.textContent=err.message||'打开失败，请稍后重试。';input.value='';input.disabled=false;button.disabled=false;input.focus()}});
 button.disabled=false;button.textContent='解锁内容 →';
})();
