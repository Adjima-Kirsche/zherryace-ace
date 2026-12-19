# zherryace — Art Portfolio (Minimalist Makoa-Inspired Bento Grid)

เว็บพอร์ตโฟลิโอศิลปะสไตล์มินิมอลแบบ Bento Grid (ขาว/เทาอ่อน · ตัวอักษรดำ · เน้นสีแดง) ออกแบบมาให้พร้อมอัปโหลดขึ้น **GitHub Pages** ทันทีโดยไม่ต้อง build หรือติดตั้ง dependency ใดๆ

## โครงสร้างไฟล์

```text
zherryace-portfolio/
├── index.html              # หน้าเว็บหลัก (About, Skills, Works, Contact, Lightbox, Edit Studio)
├── style.css               # ธีม Bento Grid และ Responsive CSS
├── data.js                 # ข้อมูลโปรไฟล์ ลิงก์ และรายการผลงานเริ่มต้น (แก้ไขถาวรที่นี่)
├── app.js                  # ระบบกรองหมวดหมู่, Lightbox, IndexedDB Editor, Export/Import
├── .nojekyll               # ป้องกัน GitHub Pages รัน Jekyll
├── README.md               # คู่มือการใช้งาน
└── images/
    ├── avatar.svg
    ├── digital-artist/     # รูปงาน Digital Artist
    ├── drawing/            # รูปงาน Drawing (ลายเส้นเชอรี่ / วาดมือ)
    ├── doodle-art/         # รูปงาน Doodle Art
    ├── manga/              # รูปงาน Manga / Storyboard
    └── teaching-kids/      # รูปกิจกรรม Teaching Kids
```

## วิธีอัปโหลดขึ้น GitHub Pages

1. แตกไฟล์ `zherryace-portfolio.zip` บนคอมพิวเตอร์
2. สร้าง Repository ใหม่บน GitHub (เช่น `zherryace-portfolio` หรือ `<username>.github.io`)
3. เข้าไปใน Repository → กด **Add file → Upload files**
4. ลากไฟล์และโฟลเดอร์ **ทั้งหมดข้างใน `zherryace-portfolio/`** (คือ `index.html`, `style.css`, `data.js`, `app.js`, `.nojekyll`, `README.md`, และโฟลเดอร์ `images/`) ไปวางแล้วกด **Commit changes**
   > หมายเหตุ: `index.html` ต้องอยู่ชั้นนอกสุด (root) ของ Repository เพื่อให้ GitHub Pages เปิดหน้าเว็บได้ทันที
5. ไปที่ **Settings → Pages** → หัวข้อ *Build and deployment* เลือก Branch `main` / Folder `/ (root)` → กด **Save**
6. รอประมาณ 1–2 นาที เว็บจะออนไลน์ที่ `https://<username>.github.io/<repo-name>/`

## วิธีใส่รูปงานจริง & อัปเดตข้อมูลให้คนอื่นเห็นถาวร

- **Edit Studio ในเบราว์เซอร์:** กดปุ่ม **Edit Studio** มุมขวาบนเพื่อเพิ่มผลงาน แก้ไขโปรไฟล์ หรือทดลองอัปโหลดรูปจากเครื่อง (บันทึกใน IndexedDB ของเบราว์เซอร์นั้นๆ เท่านั้น)
- **ทำให้ขึ้นหน้าเว็บจริงบน GitHub Pages:**
  1. นำไฟล์รูปจริง (`.jpg`, `.png`, `.webp`) ไปใส่ในโฟลเดอร์ `images/<หมวดหมู่>/` และอัปโหลดขึ้น GitHub
  2. ระบุพาธไฟล์ เช่น `images/drawing/my-sketch-01.jpg` ใน Edit Studio (หรือแก้ใน `data.js` โดยตรง)
  3. ไปที่แท็บ **Backup & GitHub → Export data.js** เพื่อดาวน์โหลดไฟล์ `data.js` ตัวใหม่ไปอัปโหลดทับไฟล์เดิมใน GitHub
