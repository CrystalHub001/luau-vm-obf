# Crystal Obfuscator

เว็บแอปแบบ Static ใช้งานได้บนมือถือและคอมพิวเตอร์ ไม่ต้องติดตั้งแพ็กเกจหรือ backend

## วิธีใช้งานบนมือถือ
1. แตกไฟล์ ZIP
2. เปิด `index.html` ด้วยเบราว์เซอร์ หรืออัปโหลดทั้งโฟลเดอร์ไปยัง static hosting
3. วางโค้ด Lua/Luau แล้วเลือกตัวเลือก
4. กด OBFUSCATE CODE
5. คัดลอกผลลัพธ์ หรือดาวน์โหลดเป็น `.lua` / `.luau`

## ความสามารถ
- แปลง string literal เป็น `string.char(...)` (UTF-8 bytes)
- ลบคอมเมนต์แบบ Lua รวมถึง long comments
- compact whitespace โดยพยายามรักษาการแยก token
- ประมวลผลในเครื่องผู้ใช้ ไม่มีการส่ง source ไป server

## ข้อจำกัดที่ควรทราบ
- เป็น source transformer แบบ conservative ไม่ใช่ compiler/parser เต็มรูปแบบ
- ยังไม่ทำ local-variable renaming, control-flow flattening หรือ anti-tamper เพราะการทำโดยไม่มี AST และ scope analysis อาจทำให้ semantics เปลี่ยน
- การแปลง string ใช้ `string.char`; สภาพแวดล้อมที่ปิด standard string library อาจรันไม่ได้
- Lua และ Luau มี syntax/behavior ต่างกัน เครื่องมือนี้ไม่ได้ transpile ข้าม dialect
- ควรทดสอบผลลัพธ์ในสภาพแวดล้อมเป้าหมายก่อนใช้งานจริง
- Obfuscation ไม่ใช่ encryption และไม่สามารถป้องกันการ reverse engineering ได้

## โครงสร้าง
- `index.html` — หน้าเว็บ
- `style.css` — รูปแบบหน้าจอ responsive
- `app.js` — tokenizer และ transformation engine
