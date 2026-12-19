'use strict';
const maxFile=25*1024*1024,maxCase=50*1024*1024;
const mime={doc:'application/msword',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',pdf:'application/pdf'}
const fmtSize=n=>n<1048576?Math.max(1,Math.round(n/1024))+' KB':(n/1048576).toFixed(1)+' MB'
const hexDigest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('')
function saveBlob(blob,name){
 const a=document.createElement('a')
 a.href=URL.createObjectURL(blob);a.download=name
 document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
// 只查找 Word 正文，不执行宏，不加载外部关系或内嵌对象。
function wordEntry(buffer){
 const v=new DataView(buffer),n=buffer.byteLength,u16=i=>v.getUint16(i,true),u32=i=>v.getUint32(i,true)
 let e=n-22
 while(e>=Math.max(0,n-65557)&&u32(e)!==0x06054b50)e--
 if(e<Math.max(0,n-65557))throw Error('Word 压缩目录不完整')
 let p=u32(e+16)
 for(let i=0;i<u16(e+10);i++){
  if(p+46>e||u32(p)!==0x02014b50)break
  const len=u16(p+28),extra=u16(p+30),comment=u16(p+32)
  if(p+46+len>e)break
  const name=new TextDecoder().decode(new Uint8Array(buffer,p+46,len))
  if(name==='word/document.xml'){
   const offset=u32(p+42)
   if(offset+30>e||u32(offset)!==0x04034b50)break
   const begin=offset+30+u16(offset+26)+u16(offset+28),end=begin+u32(p+20)
   if(end>e)break
   return {begin,end,method:u16(p+10),size:u32(p+24)}
  }
  p+=46+len+extra+comment
 }
 throw Error('未找到 Word 正文，请选择正常的 .docx 文件')
}
async function documentLines(blob){
 const buf=await blob.arrayBuffer(),{begin,end,method,size}=wordEntry(buf),limit=6*1024*1024
 if(size>limit||![0,8].includes(method))throw Error('正文较大或压缩方式特殊，请下载原件查看')
 let stream=blob.slice(begin,end).stream()
 if(method===8)stream=stream.pipeThrough(new DecompressionStream('deflate-raw'))
 const reader=stream.getReader(),parts=[]
 let total=0
 for(;;){
  const {value,done}=await reader.read()
  if(done)break
  total+=value.length
  if(total>limit){await reader.cancel();throw Error('正文较大，请下载原件查看')}
  parts.push(value)
 }
 const xml=await new Blob(parts).text()
 if(total!==size||/<!DOCTYPE|<!ENTITY/i.test(xml))throw Error('不支持该正文格式，请下载原件查看')
 const doc=new DOMParser().parseFromString(xml,'application/xml')
 const lines=Array.from(doc.getElementsByTagNameNS('*','p'),p=>Array.from(p.getElementsByTagNameNS('*','t'),t=>t.textContent).join('').trim()).filter(Boolean)
 if(doc.querySelector('parsererror')||!lines.length)throw Error('未读到文字，可下载原件核对后填写')
 return lines
}
async function prepare(file){
 const kind=file.name.split('.').pop().toLowerCase()
 if(!Object.hasOwn(mime,kind)||!file.name.includes('.')||/[\/\\\x00-\x1f\u202a-\u202e\u2066-\u2069]/i.test(file.name)||file.name.length>255)throw Error('请选择 Word（.docx、.doc）或 PDF 文件，检查文件名')
 if(!file.size||file.size>maxFile)throw Error('附件不能为空，每份最大 25 MB')
 const bytes=await file.arrayBuffer(),head=new Uint8Array(bytes,0,Math.min(1024,bytes.byteLength))
 const ole=[208,207,17,224,161,177,26,225].every((x,i)=>head[i]===x)
 let type=kind
 if(kind==='pdf'){
  const tail=new TextDecoder().decode(bytes.slice(-4096))
  if(!new TextDecoder().decode(head).includes('%PDF-')||!tail.includes('%%EOF'))throw Error('PDF 文件头或尾部不完整，请检查原件')
 }else if(kind==='docx'&&!ole)wordEntry(bytes)
 else if(ole)type='doc'
 else throw Error('Word 文件格式不符，请另存为 .docx 再试')
 const sha=await hexDigest(bytes)
 return {name:file.name,size:file.size,kind,type,sha,blob:new Blob([bytes],{type:mime[kind]})}
}

function base64(buf){
 let data='',x=new Uint8Array(buf);
 for(let i=0;i<x.length;i+=16384)data+=String.fromCharCode(...x.subarray(i,i+16384));
 return btoa(data);
}
async function exportPack(record){
 const files=[];
 for(const f of record.files)files.push({name:f.name,sha:f.sha,data:base64(await f.blob.arrayBuffer())});
 const {share,...snapshot}=record;
 const item={...snapshot,files}; // 不在备份里复制报告访问地址或撤销凭据。
 const hash=await hexDigest(new TextEncoder().encode(JSON.stringify(item)));
 saveBlob(new Blob([JSON.stringify({format:'call31-v2',item,hash})],{type:'application/json'}),'本机访谈-'+record.id.slice(0,8)+'.json')
}
async function unpack(file){
 if(!file||file.size>76*1024*1024)throw Error('备份文件过大');
 const pack=JSON.parse(await file.text()),r=pack.item;
 if(pack.format!=='call31-v2'||!r||pack.hash!==await hexDigest(new TextEncoder().encode(JSON.stringify(r))))throw Error('请导入本版本未改动的访谈备份。旧版记录请在原工具恢复。');
 const ok=v=>typeof v==='string'&&v.length<=6000;
 if(!Array.isArray(r.files)||r.files.length>20||!Array.isArray(r.a)||r.a.length>10||!r.a.every(ok)||!ok(r.draft)||!ok(r.name)||!Number.isFinite(r.start)||!Array.isArray(r.q)||r.q.length!==r.a.length||!r.q.every(ok))throw Error('访谈记录不完整');
 const files=[];let total=0;
 for(const f of r.files){
   const blob=Uint8Array.from(atob(f.data),x=>x.charCodeAt(0)),x=await prepare(new File([blob],String(f.name)));
   if((total+=x.size)>maxCase||x.sha!==f.sha)throw Error('原件校验未通过');
   files.push(x);
 }
 const follow={};
 for(const key of ['note','time','owner','next','stage','proof'])if(ok(r.follow?.[key]))follow[key]=r.follow[key];
 const record={flow:2,a:r.a,q:r.q,files,follow,draft:r.draft,name:r.name,example:r.example===true,start:r.start,done:r.done===true,finished:Number.isFinite(r.finished)?r.finished:null,version:1,source:ok(r.source)?r.source:''};
 if(r.flow!==3)return record;
 if(!Number.isInteger(r.cursor)||r.cursor<0||r.cursor>=10||r.cursor>r.a.length||
    (r.editing!=null&&(!record.done||!Number.isInteger(r.editing)||r.editing<0||r.editing>=r.a.length))||
    !r.drafts||Array.isArray(r.drafts)||typeof r.drafts!=='object'||
    Object.entries(r.drafts).some(([k,v])=>!/^[0-9]$/.test(k)||+k>r.a.length||!ok(v)||v.length>1600))throw Error('草稿位置不完整');
 if(Array.isArray(r.summary)&&r.summary.length===3&&r.summary.every(t=>ok(t)&&t.length<=100))record.summary=r.summary;
 if(record.example&&Number.isInteger(r.practice)&&r.practice>=0&&r.practice<3)record.practice=r.practice;
 return {...record,flow:3,drafts:r.drafts,editing:r.editing??null,cursor:r.cursor};
}
