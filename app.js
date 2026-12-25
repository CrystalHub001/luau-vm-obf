const $ = id => document.getElementById(id);
const source = $("source"), output = $("output"), statusEl = $("status");
function stats(){ $("inputStats").textContent = `${source.value.length.toLocaleString()} characters`; }
source.addEventListener("input", stats);
$("clearInput").onclick = () => { source.value=""; stats(); source.focus(); };
$("pasteBtn").onclick = async () => { try { source.value = await navigator.clipboard.readText(); stats(); status("วางโค้ดแล้ว"); } catch(e){ status("เบราว์เซอร์ไม่อนุญาต Clipboard กรุณาวางด้วยตนเอง"); } };
function status(s){ statusEl.textContent=s; }
function isWord(c){ return !!c && /[A-Za-z0-9_]/.test(c); }
function longBracket(src, i){
  if(src[i] !== "[") return null;
  let j=i+1; while(src[j]==="=") j++;
  if(src[j] !== "[") return null;
  const eq=src.slice(i+1,j), close="]"+eq+"]";
  const end=src.indexOf(close,j+1);
  return {end:end<0?src.length:end+close.length, value:src.slice(i,end<0?src.length:end+close.length)};
}
function tokenize(src, stripComments){
  const out=[]; let i=0;
  while(i<src.length){
    const c=src[i], start=i;
    if(/\s/.test(c)){ let v=c; i++; while(i<src.length && /\s/.test(src[i]))v+=src[i++]; out.push({t:"ws",v}); continue; }
    if(c==="-" && src[i+1]==="-"){
      i+=2; const lb=longBracket(src,i);
      if(lb){i=lb.end;} else {while(i<src.length && src[i]!=="\n")i++;}
      if(!stripComments) out.push({t:"comment",v:src.slice(start,i)});
      else out.push({t:"ws",v:" "});
      continue;
    }
    if(c==="'" || c==='"'){
      const q=c; i++;
      while(i<src.length){ if(src[i]==="\\"){i+=2;continue;} if(src[i]===q){i++;break;} i++; }
      out.push({t:"string",v:src.slice(start,i)}); continue;
    }
    if(c==="["){
      const lb=longBracket(src,i);
      if(lb){i=lb.end;out.push({t:"string",v:lb.value});continue;}
    }
    if(/[A-Za-z_]/.test(c)){i++;while(i<src.length && /[A-Za-z0-9_]/.test(src[i]))i++;out.push({t:"word",v:src.slice(start,i)});continue;}
    if(/[0-9]/.test(c) || (c==="." && /[0-9]/.test(src[i+1]||""))){
      i++;
      while(i<src.length && /[A-Za-z0-9_.]/.test(src[i]))i++;
      if((src[i]==="+"||src[i]==="-") && /[eE]/.test(src[i-1]||"")){i++;while(/[0-9]/.test(src[i]||""))i++;}
      out.push({t:"number",v:src.slice(start,i)});continue;
    }
    const op=["...", "//=", "<<=", ">>=", "..", "//", "==", "~=", "<=", ">=", "::", "<<", ">>", "+=", "-=", "*=", "/=", "%=", "^="].find(x=>src.startsWith(x,i));
    if(op){i+=op.length;out.push({t:"symbol",v:op});}else{i++;out.push({t:"symbol",v:c});}
  }
  return out;
}
function decodeLuaString(raw){
  if(raw.startsWith("[")) return raw.slice(raw.indexOf("[",1)+1, raw.lastIndexOf("]"));
  const q=raw[0]; let s=raw.slice(1,raw.endsWith(q)?-1:undefined), out="";
  for(let i=0;i<s.length;i++){
    if(s[i]!=="\\"){out+=s[i];continue;}
    i++; const c=s[i]; if(c===undefined)break;
    const simple={a:"\x07",b:"\b",f:"\f",n:"\n",r:"\r",t:"\t",v:"\v","\\":"\\",'"':'"',"'":"'"};
    if(c in simple){out+=simple[c];continue;}
    if(c==="\n"){out+="\n";continue;} if(c==="\r"){if(s[i+1]==="\n")i++;out+="\n";continue;}
    if(c==="z"){while(/\s/.test(s[i+1]||""))i++;continue;}
    if(c==="x" && /^[0-9a-fA-F]{2}$/.test(s.slice(i+1,i+3))){out+=String.fromCharCode(parseInt(s.slice(i+1,i+3),16));i+=2;continue;}
    if(c==="u" && s[i+1]==="{"){const e=s.indexOf("}",i+2);if(e>0){out+=String.fromCodePoint(parseInt(s.slice(i+2,e),16));i=e;continue;}}
    if(/[0-9]/.test(c)){let n=c;for(let k=0;k<2 && /[0-9]/.test(s[i+1]||"");k++)n+=s[++i];out+=String.fromCharCode(Number(n)%256);continue;}
    out+=c;
  }
  return out;
}
function encodeString(raw){
  const val=decodeLuaString(raw), bytes=new TextEncoder().encode(val);
  if(!bytes.length)return '""';
  const chunks=[];
  for(let i=0;i<bytes.length;i+=48) chunks.push("string.char("+Array.from(bytes.slice(i,i+48)).join(",")+")");
  return chunks.length===1?chunks[0]:"("+chunks.join("..")+")";
}
function needsSpace(a,b){
  if(!a||!b)return false;
  const left=a.v.slice(-1), right=b.v[0];
  if((isWord(left)||left==="." && /[0-9]/.test(right)) && (isWord(right)||right==="." && /[0-9]/.test(left)))return true;
  if((left==="-"&&right==="-")||(left==="."&&right===".")||(left==="/"&&right==="/")||(left==="="&&right==="=")||(left==="~"&&right==="=")||(left==="<"&&right==="=")||(left===">"&&right==="="))return true;
  return false;
}
function transform(src, opts){
  const tokens=tokenize(src,opts.stripComments);
  const cooked=tokens.map(t=>t.t==="string"&&opts.encodeStrings?{t:"expr",v:encodeString(t.v)}:t).filter(t=>t.t!=="comment");
  let result="", prev=null;
  for(const t of cooked){
    if(t.t==="ws"){
      if(!opts.compact){result+=t.v;prev=null;}
      else if(!result.endsWith(" ") && !result.endsWith("\n") && !result.endsWith("\t") && !result.endsWith("\r")) {
        // Keep a separator only where removing whitespace could merge tokens.
        const next=cooked[cooked.indexOf(t)+1];
        if(needsSpace(prev,next)) result+=" ";
      }
      continue;
    }
    if(opts.compact && needsSpace(prev,t)) result+=" ";
    result+=t.v; prev=t;
  }
  return result.trim();
}
$("obfuscate").onclick=()=>{
  try{
    if(!source.value.trim()){status("กรุณาใส่โค้ดก่อน");return;}
    const result=transform(source.value,{encodeStrings:$("encodeStrings").checked,stripComments:$("stripComments").checked,compact:$("compact").checked});
    output.value=result;
    $("outputStats").textContent=`${result.length.toLocaleString()} CHARS`;
    status("สำเร็จ — ตรวจสอบผลลัพธ์ก่อนนำไปใช้งาน");
  }catch(e){status("เกิดข้อผิดพลาด: "+e.message);}
};
$("copyBtn").onclick=async()=>{if(!output.value){status("ยังไม่มีผลลัพธ์");return;}try{await navigator.clipboard.writeText(output.value);status("คัดลอกแล้ว");}catch(e){output.select();status("เลือกข้อความแล้ว กด Copy จากเมนูเครื่อง");}};
function download(ext){if(!output.value){status("ยังไม่มีผลลัพธ์");return;}const blob=new Blob([output.value],{type:"text/plain;charset=utf-8"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download=`crystal-obfuscated.${ext}`;a.click();URL.revokeObjectURL(url);}
$("downloadLua").onclick=()=>download("lua");$("downloadLuau").onclick=()=>download("luau");
stats();