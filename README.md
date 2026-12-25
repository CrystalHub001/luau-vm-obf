# Crystal Obfuscator

เว็บแอปแบบ Static ใช้งานได้บนมือถือและคอมพิวเตอร์ ไม่ต้องติดตั้งแพ็กเกจหรือ backend

## วิธีใช้งานบนมือถือ
1. แตกไฟล์ ZIP
2. เปิด `index.html` ด้วยเบราว์เซอร์ หรืออัปโหลดทั้งโฟลเดอร์ไปยัง static hosting
3. วางโค้ด Lua/Luau แล้วเลือกตัวเลือก
4. กด OBFUSCATE CODE
5. คัดลอกผลลัพธ์ หรือดาวน์โหลดเป็น `.lua` / `.luau`

## ความสามารถ
- **String Encoding** — รวม string literal ทั้งหมดไว้ในตาราง byte เดียว เข้ารหัสแบบ offset
  แล้วถอดรหัสผ่านฟังก์ชันเดียวตอน runtime (แทนที่จะกระจาย `string.char(...)` ที่อ่านง่ายไว้ทั่วไฟล์)
- **Rename Variables** — เปลี่ยนชื่อ local variable, function parameter และ loop variable เป็น
  `_0xXXXX` โดยใช้ scope tracker แบบ token-based: แต่ละ function, if/elseif/else, while, for, do,
  repeat จะมี scope ของตัวเอง ทำให้ local ที่ประกาศในบล็อกหนึ่งจะไม่ "รั่ว" ชื่อที่เปลี่ยนไปยังโค้ด
  หลังบล็อกนั้นจบ ส่วนชื่อ field (`obj.field`), method (`obj:method`), table-constructor key
  (`{x=1}`) และ label/goto จะไม่ถูกแตะต้อง
- **Encode Numbers** — แปลงเลขจำนวนเต็มฐาน 10 ให้เป็นนิพจน์เลขคณิตที่สุ่ม (เช่น `42` →
  `(21+21)` หรือ `(6*7)`) เลขฐาน 16 / ทศนิยม / exponent จะไม่ถูกแตะ
- **Junk Code Padding** — แทรก dead-code block แบบสุ่มไว้ที่จุดเริ่มต้นและจุดสิ้นสุดของไฟล์เท่านั้น
  (ไม่แทรกกลางโค้ดเดิม เพื่อความปลอดภัย)
- ลบคอมเมนต์แบบ Lua รวมถึง long comments
- compact whitespace โดยพยายามรักษาการแยก token
- ประมวลผลในเครื่องผู้ใช้ ไม่มีการส่ง source ไป server

## ข้อจำกัดที่ควรทราบ
- เป็น source transformer แบบ conservative ไม่ใช่ compiler/parser เต็มรูปแบบ (ไม่มี AST จริง)
- การตั้งชื่อใหม่ (Rename Variables) ใช้ heuristic ในการไล่ดู token ไม่ใช่ full parser — กรณีที่พบได้บ่อย
  (closure/upvalue, function ซ้อน, if/elseif/else, for/while/repeat, method แบบ `:`, table constructor)
  ได้ทดสอบแล้วว่าให้โค้ดที่ทำงานถูกต้อง แต่โค้ดที่ซับซ้อนมาก ๆ หรือใช้ pattern แปลก ๆ
  (เช่น local ที่ใช้ชื่อซ้ำกับ metatable/metamethod พิเศษ หรือ `repeat ... until` ที่ condition
  อ้างถึง local ภายใน repeat) อาจต้องตรวจสอบผลลัพธ์เองก่อนใช้งานจริง
- ยังไม่ทำ control-flow flattening หรือ anti-tamper (checksum / self-check) เพราะเสี่ยงต่อความเข้ากันได้
  ข้าม Lua/Luau runtime ที่หลากหลาย
- การแปลง string ใช้ `string.char` และ `table.concat`; สภาพแวดล้อมที่ปิด standard string library
  อาจรันไม่ได้
- Lua และ Luau มี syntax/behavior ต่างกัน เครื่องมือนี้ไม่ได้ transpile ข้าม dialect
- ควรทดสอบผลลัพธ์ในสภาพแวดล้อมเป้าหมายก่อนใช้งานจริงเสมอ
- Obfuscation (ไม่ว่าระดับไหน) ไม่ใช่ encryption และไม่สามารถป้องกันการ reverse engineering
  ได้อย่างสมบูรณ์ — เป็นเพียงการเพิ่มต้นทุนในการอ่าน/แกะโค้ดเท่านั้น

## โครงสร้าง
- `index.html` — หน้าเว็บ
- `style.css` — รูปแบบหน้าจอ responsive
- `app.js` — tokenizer และ transformation engine
