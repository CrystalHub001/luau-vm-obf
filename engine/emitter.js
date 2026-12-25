
import { encodePayload } from "./varint.js";
import { pickSlots } from "./vm_table.js";

export function buildLocalVm(source) {
  const { seed, bytes } = encodePayload(source);
  const s = pickSlots();
  const dataLiteral = bytes.join(",");

  return [
    `return setmetatable({`,
    `[${s.charSlot}]=string.char,[${s.concatSlot}]=table.concat,`,
    `[${s.loadSlot}]=loadstring or (getgenv and getgenv().loadstring),`,
    `[${s.bxorSlot}]=function(a,b) if bit32 and bit32.bxor then return bit32.bxor(a,b) end local r,m=0,1 while a>0 or b>0 do local x,y=a%2,b%2 if x~=y then r=r+m end a=(a-x)/2 b=(b-y)/2 m=m*2 end return r end,`,
    `${s.fnDecode}=function(self,t,k) local st,i,out=1,1,{} while st~=0 do if st<=1 then if i>#t then st=0 else st=2 end elseif st<=2 then local v=((t[i]-(i-1)%7)+256)%256 out[i]=self[${s.charSlot}](self[${s.bxorSlot}](v,(k+(i-1)*17)%256)) i+=1 st=1 end end return self[${s.concatSlot}](out) end,`,
    `${s.fnStep}=function(self,payload,k) local src=self:${s.fnDecode}(payload,k) local f,err=self[${s.loadSlot}](src) if not f then return nil,err end return f() end`,
    `},{__call=function(self,payload,k) return self:${s.fnStep}(payload,k) end})({${dataLiteral}},${seed})`
  ].join("");
}
