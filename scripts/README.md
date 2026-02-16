# Scripts สำหรับจัดการ Database

## fix-unknown-owners.js

Script สำหรับแก้ไขโปรเจกต์ที่มี owner เป็น "Unknown" ให้เป็น user nateetorn@gmail.com

### วิธีใช้งาน:

1. **ดาวน์โหลด Service Account Key จาก Firebase Console:**
   - ไปที่ [Firebase Console](https://console.firebase.google.com/)
   - เลือกโปรเจกต์ `skk-cost-management`
   - ไปที่ Project Settings > Service Accounts
   - คลิก "Generate new private key"
   - บันทึกไฟล์เป็น `serviceAccountKey.json` ในโฟลเดอร์ root ของโปรเจกต์

2. **ติดตั้ง firebase-admin (ถ้ายังไม่มี):**
   ```bash
   npm install firebase-admin --save-dev
   ```

3. **รัน script:**
   ```bash
   node scripts/fix-unknown-owners.js
   ```

### สิ่งที่ script จะทำ:

1. ค้นหาโปรเจกต์ทั้งหมดที่มี `ownerName = "Unknown"`
2. ค้นหา user ที่มี email = `nateetorn@gmail.com`
3. อัพเดทโปรเจกต์เหล่านั้นให้มี:
   - `createdBy` = user ID ของ nateetorn@gmail.com
   - `ownerName` = ชื่อจริงของ user
   - `ownerEmail` = nateetorn@gmail.com

### หมายเหตุ:

- ⚠️ **อย่าลืม** เพิ่ม `serviceAccountKey.json` ใน `.gitignore` เพื่อไม่ให้ commit ขึ้น Git
- Script นี้จะรันครั้งเดียว และจะ exit เมื่อเสร็จสิ้น
- ตรวจสอบผลลัพธ์ใน console ก่อนที่จะ commit changes
