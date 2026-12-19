"""
UI smoke test บนเบราว์เซอร์จริง (Chrome + Playwright, เปิดผ่าน file://)

รัน:  python3 tests/e2e_smoke.py [โฟลเดอร์เก็บ screenshot]
ต้องมี Playwright (python) และ Chrome; ใช้ fake clock เลื่อนวันได้โดยไม่แตะโค้ดแอป
"""
import sys, os, datetime, pathlib
from playwright.sync_api import sync_playwright, expect

ROOT = pathlib.Path(__file__).resolve().parent.parent
URL = (ROOT / "index.html").as_uri()
SHOTS = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
if SHOTS:
    SHOTS.mkdir(parents=True, exist_ok=True)

passed = 0
def check(cond, msg):
    global passed
    if not cond:
        raise AssertionError(msg)
    passed += 1

def eq(actual, expected, msg=""):
    check(actual == expected, f"{msg}: expected {expected!r}, got {actual!r}")

def at(y, m, d, hh=10, mm=0):
    return datetime.datetime(y, m, d, hh, mm, 0)

def run():
    errors = []
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        ctx = browser.new_context(viewport={"width": 390, "height": 844}, timezone_id="Asia/Bangkok", locale="th-TH", device_scale_factor=2)
        page = ctx.new_page()
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.clock.install(time=at(2026, 12, 19))
        page.goto(URL)

        T = lambda tid: page.get_by_test_id(tid)
        txt = lambda tid: T(tid).inner_text().strip()

        def shot(name):
            if SHOTS:
                page.screenshot(path=str(SHOTS / f"{name}.png"), full_page=False)

        def goto_day(dt):
            page.clock.set_system_time(dt)
            page.evaluate("window.dispatchEvent(new Event('focus'))")

        def add_expense(amount, cat=None, note=""):
            T("fab-add").click()
            T("input-amount").fill(amount)
            if cat:
                T(f"cat-{cat}").click()
            if note:
                T("input-note").fill(note)
            T("submit").click()

        # ---------------------------------------------------------- 1) เปิดครั้งแรก
        expect(T("view-setup")).to_be_visible()
        shot("01-setup")
        T("input-income").fill("2000")
        T("input-saving").fill("300")
        eq(txt("preview-budget"), "฿1,700", "preview งบ")
        eq(txt("preview-today"), "฿242.86", "preview งบวันนี้")
        # ตรวจ validation: เงินเก็บมากกว่าเงินได้
        T("input-saving").fill("2500")
        T("submit").click()
        expect(T("form-error")).to_contain_text("เงินเก็บต้องไม่มากกว่า")
        T("input-saving").fill("300")
        T("submit").click()

        expect(T("view-home")).to_be_visible()
        eq(txt("today-remaining"), "฿242.86", "วันแรก วันนี้ใช้ได้อีก")
        eq(txt("remaining"), "฿1,700", "คงเหลือ")
        eq(txt("tomorrow-budget"), "฿283.33")
        eq(txt("days-after"), "6 วัน")
        eq(txt("saving"), "฿300")
        eq(txt("budget"), "฿1,700")
        shot("02-home-initial")

        # ---------------------------------------------------------- 2) ตัวอย่างสเปก: ใช้ 350
        add_expense("350", "เครื่องดื่ม", "ชานม")
        eq(txt("today-remaining"), "฿0")
        eq(txt("remaining"), "฿1,350")
        eq(txt("tomorrow-budget"), "฿225", "สเปก: เหลือ 6 วัน งบใหม่ 225")
        expect(T("banner-warn")).to_contain_text("107.14")
        eq(txt("percent-used"), "ใช้ไปแล้ว 20.6% ของงบสัปดาห์")
        shot("03-home-over-today")

        # ---------------------------------------------------------- 3) แก้เป็น 150 → 258.33
        T("tab-expenses").click()
        eq(T("expense-row").count(), 1)
        T("expense-row").first.click()
        T("input-amount").fill("150")
        T("submit").click()
        T("tab-home").click()
        eq(txt("remaining"), "฿1,550")
        eq(txt("tomorrow-budget"), "฿258.33", "สเปก: ใช้ 150 → 258.33")
        eq(txt("today-remaining"), "฿92.86")
        eq(T("banner-warn").count(), 0, "ไม่ควรมี warn เมื่อไม่เกิน")

        # ลบ (ต้องยืนยัน)
        T("tab-expenses").click()
        T("expense-row").first.click()
        T("delete-expense").click()
        T("confirm-cancel").click()
        eq(T("expense-row").count(), 1, "ยกเลิกลบแล้วต้องยังอยู่")
        T("expense-row").first.click()
        T("delete-expense").click()
        T("confirm-ok").click()
        eq(T("expense-row").count(), 0)
        expect(T("empty")).to_be_visible()
        T("tab-home").click()
        eq(txt("today-remaining"), "฿242.86", "ลบแล้วกลับเป็นค่าเริ่มต้น")

        # ---------------------------------------------------------- 4) validation ฟอร์มรายจ่าย
        T("fab-add").click()
        T("submit").click()
        expect(T("form-error")).to_contain_text("กรอกจำนวนเงิน")
        T("input-amount").fill("abc")
        T("submit").click()
        expect(T("form-error")).to_contain_text("ตัวเลข")
        T("input-amount").fill("10.555")
        T("submit").click()
        expect(T("form-error")).to_contain_text("ทศนิยม")
        T("input-amount").fill("-5")
        T("submit").click()
        expect(T("form-error")).to_be_visible()
        # วันที่อนาคตเลือกไม่ได้ (max = วันนี้) และถ้าฝืนส่งค่าเข้ามา model ปฏิเสธ
        eq(T("input-date").get_attribute("max"), "2026-12-19", "max date = วันนี้")
        T("input-date").fill("2026-12-22")
        T("input-amount").fill("50")
        T("submit").click()
        expect(T("form-error")).to_contain_text("ล่วงหน้า")
        T("sheet-close").click()
        eq(T("sheet-expense").count(), 0)

        # XSS: รายละเอียดต้องถูกแสดงเป็นข้อความ
        add_expense("350", "อาหาร", "<img src=x onerror=window.__xss=1>")
        T("tab-expenses").click()
        eq(page.evaluate("window.__xss === undefined"), True, "ไม่มี XSS")
        check("<img" in T("expense-row").first.inner_text(), "ต้องแสดง tag เป็นข้อความ")
        shot("04-expenses")

        # ---------------------------------------------------------- 5) เปลี่ยนวัน → คำนวณใหม่
        goto_day(at(2026, 12, 20))
        T("tab-home").click()
        eq(txt("today-budget"), "฿225", "วันถัดไป งบวันนี้ = 1350/6")
        eq(txt("today-remaining"), "฿225")
        eq(txt("today-spent"), "฿0")
        eq(txt("days-after"), "5 วัน")
        eq(txt("tomorrow-budget"), "฿270")  # 1350/5

        # ---------------------------------------------------------- 6) แก้เงินเก็บ → คำนวณใหม่
        T("edit-money").click()
        T("input-saving").fill("500")
        T("submit").click()
        eq(txt("budget"), "฿1,500")
        eq(txt("saving"), "฿500")
        eq(txt("remaining"), "฿1,150")
        eq(txt("today-budget"), "฿191.67")  # (1500-350)/6

        # ---------------------------------------------------------- 7) ข้อมูลคงอยู่หลัง reload
        page.reload()
        T("tab-home").wait_for()
        eq(txt("budget"), "฿1,500", "reload แล้วข้อมูลยังอยู่")
        eq(txt("days-after"), "5 วัน")

        # ---------------------------------------------------------- 8) สรุปสัปดาห์ที่กำลังดำเนินอยู่
        T("tab-summary").click()
        eq(txt("sum-spent"), "฿350")
        eq(txt("sum-top-category"), "อาหาร · ฿350")
        eq(txt("sum-max-day"), "ส. 19 ธ.ค. · ฿350")
        shot("05-summary-live")

        # ---------------------------------------------------------- 9) เงินหมดก่อนครบสัปดาห์
        T("tab-home").click()
        add_expense("1150", "ช้อปปิ้ง")
        eq(txt("remaining"), "฿0")
        eq(txt("today-remaining"), "฿0")
        expect(T("banner-danger")).to_contain_text("เงินไม่เพียงพอ")
        shot("06-home-depleted")

        # ใช้เกินงบ
        add_expense("100", "อื่น ๆ")
        eq(txt("remaining"), "฿0", "ไม่ติดลบ")
        expect(T("banner-danger")).to_contain_text("ใช้เกินงบ ฿100")
        T("tab-summary").click()
        eq(txt("sum-overspent"), "฿100")
        # ได้รับ 2000, ใช้จริง 350+1150+100 = 1600 → เก็บจริง 400 ต่ำกว่าเป้า 500 อยู่ 100
        eq(txt("cmp-actual"), "฿400")
        eq(txt("cmp-target"), "฿500")
        expect(T("cmp-chip")).to_contain_text("ต่ำกว่าเป้า")
        shot("07-summary-over")

        # ลบรายการเกินออก เพื่อให้สัปดาห์ถัดไปมียอดคงเหลือไว้พิสูจน์ว่าไม่ยกยอด
        T("tab-expenses").click()
        T("expense-row").filter(has_text="อื่น ๆ").first.click()
        T("delete-expense").click()
        T("confirm-ok").click()
        T("expense-row").filter(has_text="ช้อปปิ้ง").first.click()
        T("input-amount").fill("200")
        T("submit").click()
        # สัปดาห์นี้: ใช้ 350 + 200 = 550, งบ 1500 → เหลือ 950

        # ---------------------------------------------------------- 10) จบสัปดาห์ → เริ่มสัปดาห์ใหม่ ไม่ยกยอด
        goto_day(at(2026, 12, 26))
        expect(T("view-newweek")).to_be_visible()
        eq(txt("recap-spent"), "฿550")
        eq(txt("recap-leftover"), "฿950")
        eq(txt("recap-actual"), "฿1,450")  # 2000 - 550
        check("26 ธ.ค." in txt("new-range") and "1 ม.ค." in txt("new-range"), "ช่วงสัปดาห์ใหม่ 26 ธ.ค. – 1 ม.ค.: " + txt("new-range"))
        eq(T("input-income").input_value(), "2000", "prefill ยอดเดิม")
        eq(T("input-saving").input_value(), "500")
        shot("08-newweek")
        T("input-income").fill("1800")
        T("input-saving").fill("300")
        eq(txt("preview-budget"), "฿1,500")
        T("submit").click()

        expect(T("view-home")).to_be_visible()
        eq(txt("budget"), "฿1,500", "งบใหม่ไม่รวมเงินเหลือเก่า 950")
        eq(txt("remaining"), "฿1,500")
        eq(txt("spent"), "฿0")
        eq(txt("days-after"), "6 วัน")
        eq(txt("today-budget"), "฿214.29")

        # ---------------------------------------------------------- 11) ประวัติแยกสัปดาห์ + แก้สัปดาห์ที่ปิดแล้ว (L4-a)
        T("tab-expenses").click()
        eq(T("week-select").locator("option").count(), 2)
        eq(T("expense-row").count(), 0, "สัปดาห์ใหม่ยังไม่มีรายจ่าย")
        old_id = T("week-select").locator("option").nth(1).get_attribute("value")
        T("week-select").select_option(old_id)
        eq(T("expense-row").count(), 2)
        expect(page.get_by_text("สัปดาห์นี้ปิดแล้ว")).to_be_visible()
        T("expense-row").first.click()
        eq(T("input-date").get_attribute("min"), "2026-12-19", "จำกัดวันที่ในช่วงสัปดาห์เดิม")
        eq(T("input-date").get_attribute("max"), "2026-12-25")
        T("input-amount").fill("100")
        T("submit").click()
        T("tab-home").click()
        eq(txt("remaining"), "฿1,500", "แก้สัปดาห์เก่าแล้วสัปดาห์ใหม่ไม่เปลี่ยน")
        # regression: FAB หน้าหลักต้องเพิ่มเข้าสัปดาห์ปัจจุบัน แม้แท็บรายจ่ายค้างสัปดาห์เก่าอยู่
        T("fab-add").click()
        eq(T("input-date").input_value(), "2026-12-26", "FAB หน้าหลัก ใช้วันนี้ในสัปดาห์ปัจจุบัน")
        eq(T("input-date").get_attribute("min"), "2026-12-26")
        T("sheet-close").click()
        T("tab-summary").click()
        # หลังกลับมาแท็บสรุป ยังเลือกสัปดาห์เก่าอยู่ ตรวจค่า
        sel_val = T("week-select").input_value()
        eq(sel_val, old_id)
        eq(txt("sum-spent"), "฿450")  # 350 + 100 (หรือ 100+350)
        eq(txt("sum-leftover"), "฿1,050")
        shot("09-summary-closed")

        # ---------------------------------------------------------- 12) ตั้งค่า: เปลี่ยนวันเริ่มสัปดาห์
        T("open-settings").click()
        T("select-weekday").select_option("1")
        expect(T("weekday-hint")).to_contain_text("สัปดาห์ปรับรอบ")
        shot("10-settings")
        T("save-weekday").click()
        eq(T("sheet-settings").count(), 0)

        # ---------------------------------------------------------- 13) Dark mode + iPad
        page.emulate_media(color_scheme="dark")
        T("tab-home").click()
        shot("11-home-dark")
        page.emulate_media(color_scheme="light")
        page.set_viewport_size({"width": 820, "height": 1180})
        shot("12-home-ipad")
        T("fab-add").click()
        page.wait_for_timeout(400)  # รอ animation ของ sheet จบก่อนถ่ายภาพ
        shot("13-sheet-ipad")
        T("sheet-close").click()
        page.set_viewport_size({"width": 320, "height": 640})  # จอเล็กสุด
        T("tab-home").click()
        overflow = page.evaluate("document.documentElement.scrollWidth > document.documentElement.clientWidth")
        eq(overflow, False, "จอ 320px ต้องไม่มี horizontal scroll")
        T("tab-summary").click()
        overflow = page.evaluate("document.documentElement.scrollWidth > document.documentElement.clientWidth")
        eq(overflow, False, "สรุป 320px ต้องไม่มี horizontal scroll")
        T("tab-expenses").click()
        overflow = page.evaluate("document.documentElement.scrollWidth > document.documentElement.clientWidth")
        eq(overflow, False, "รายจ่าย 320px ต้องไม่มี horizontal scroll")

        # ---------------------------------------------------------- 14) ข้อมูลเสียใน LocalStorage
        page.set_viewport_size({"width": 390, "height": 844})
        page.evaluate("localStorage.setItem('weeklyWallet.v1', '{broken')")
        page.reload()
        expect(T("view-setup")).to_be_visible()
        expect(T("banner-danger")).to_contain_text("อ่านข้อมูลเดิมไม่ได้")
        eq(page.evaluate("localStorage.getItem('weeklyWallet.v1.corrupt')"), "{broken", "เก็บสำเนาข้อมูลเสียไว้")
        shot("14-corrupt")

        # ---------------------------------------------------------- 15) เบราว์เซอร์บล็อก storage
        page2 = ctx.new_page()
        page2.on("pageerror", lambda e: errors.append("page2: " + str(e)))
        page2.add_init_script("Storage.prototype.setItem = function(){ throw new Error('blocked'); }")
        page2.goto(URL)
        expect(page2.get_by_test_id("banner-danger")).to_contain_text("บล็อกการเก็บข้อมูล")
        page2.get_by_test_id("input-income").fill("1000")
        page2.get_by_test_id("submit").click()
        expect(page2.get_by_test_id("view-home")).to_be_visible()   # ยังใช้งานได้ (ในหน่วยความจำ)
        page2.close()

        browser.close()

    real_errors = [e for e in errors if "favicon" not in e.lower()]
    check(not real_errors, "console/page errors: " + "; ".join(real_errors))
    print(f"E2E OK — {passed} checks passed")

if __name__ == "__main__":
    run()
