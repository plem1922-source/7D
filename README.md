# Weekly Wallet

บริหารเงินรายสัปดาห์แบบ Dynamic Budget — HTML/CSS/JS ล้วน เก็บข้อมูลใน LocalStorage ไม่มี backend

## ใช้งาน
- เปิด `index.html` ได้เลย (ดับเบิลคลิก หรือ deploy ขึ้น GitHub Pages: Settings → Pages → branch `main` / root)
- ไม่มี build step ไม่มี dependency

## โครงสร้าง
```
index.html
css/   theme.css (สี/dark mode) · base.css (layout) · components.css
js/    dateutil · format · calc · model · storage   ← logic ล้วน ไม่แตะ DOM (เทสต์ด้วย Node)
       dom · views · app                            ← UI
tests/ *.test.js (Node) · e2e_smoke.py (Chrome + Playwright)
PROJECT.md   decisions / state / changelog
```

## ทดสอบ
```
npm test                      # unit tests (Node 20+), ไม่ต้องติดตั้งอะไร
python3 tests/e2e_smoke.py    # UI ใน Chrome จริง (ต้องมี Playwright + Chrome) [โฟลเดอร์เก็บ screenshot]
```

## สูตร
- งบใช้จ่าย = เงินที่ได้รับ − เงินเก็บ
- งบวันนี้ = (งบใช้จ่าย − ยอดใช้ที่ไม่ใช่ของวันนี้) ÷ วันที่เหลือ (นับวันนี้)
- วันนี้ใช้ได้อีก = งบวันนี้ − ยอดใช้วันนี้
- งบต่อวันหลังวันนี้ = เงินคงเหลือ ÷ วันที่เหลือไม่รวมวันนี้
