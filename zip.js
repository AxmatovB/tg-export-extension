// Минимальный сборщик ZIP без сжатия (метод STORE) и без зависимостей.
// Используется content.js через window.__tgxZip(entries), где entries — массив
// { name: 'путь/в/архиве', data: Uint8Array }. Имена пишутся в UTF-8 (флаг 0x0800).
// Ограничения формата без ZIP64: архив до 4 ГБ и не больше 65 535 файлов.
(()=>{
const T=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;T[n]=c>>>0}
const crc32=b=>{let c=0xFFFFFFFF;for(let i=0;i<b.length;i++)c=T[(c^b[i])&255]^(c>>>8);return(c^0xFFFFFFFF)>>>0};
function makeZip(entries){
 const enc=new TextEncoder(),parts=[],cd=[];let off=0;
 for(const e of entries){
  const nm=enc.encode(e.name),crc=crc32(e.data),sz=e.data.length;
  const lh=new DataView(new ArrayBuffer(30));
  lh.setUint32(0,0x04034b50,true);lh.setUint16(4,20,true);lh.setUint16(6,0x0800,true);lh.setUint16(12,0x21,true);
  lh.setUint32(14,crc,true);lh.setUint32(18,sz,true);lh.setUint32(22,sz,true);lh.setUint16(26,nm.length,true);
  parts.push(lh.buffer,nm,e.data);
  const ch=new DataView(new ArrayBuffer(46));
  ch.setUint32(0,0x02014b50,true);ch.setUint16(4,20,true);ch.setUint16(6,20,true);ch.setUint16(8,0x0800,true);ch.setUint16(14,0x21,true);
  ch.setUint32(16,crc,true);ch.setUint32(20,sz,true);ch.setUint32(24,sz,true);ch.setUint16(28,nm.length,true);ch.setUint32(42,off,true);
  cd.push(ch.buffer,nm);off+=30+nm.length+sz;
 }
 let cs=0;for(const p of cd)cs+=p.byteLength;
 const en=new DataView(new ArrayBuffer(22));
 en.setUint32(0,0x06054b50,true);en.setUint16(8,entries.length,true);en.setUint16(10,entries.length,true);en.setUint32(12,cs,true);en.setUint32(16,off,true);
 return new Blob([...parts,...cd,en.buffer],{type:'application/zip'});
}
(typeof window!=='undefined'?window:globalThis).__tgxZip=makeZip;
})();
