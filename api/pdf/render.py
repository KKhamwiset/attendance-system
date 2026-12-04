from weasyprint import HTML, URLFetcher
import json
import re
import sys
from datetime import date as Date, datetime, timedelta, timezone
from pathlib import Path
from jinja2 import Environment, FileSystemLoader

# ① โฟลเดอร์ templates ที่อยู่ข้างๆ render.py
TEMPLATES_DIR = Path(__file__).parent / "templates"
OUT_DIR = Path(__file__).parent / "out"


THAI_MONTHS = {
    1: "ม.ค.",
    2: "ก.พ.",
    3: "มี.ค.",
    4: "เม.ย.",
    5: "พ.ค.",
    6: "มิ.ย.",
    7: "ก.ค.",
    8: "ส.ค.",
    9: "ก.ย.",
    10: "ต.ค.",
    11: "พ.ย.",
    12: "ธ.ค.",
}

THAI_MONTHS_FULL = {
    1: "มกราคม",
    2: "กุมภาพันธ์",
    3: "มีนาคม",
    4: "เมษายน",
    5: "พฤษภาคม",
    6: "มิถุนายน",
    7: "กรกฎาคม",
    8: "สิงหาคม",
    9: "กันยายน",
    10: "ตุลาคม",
    11: "พฤศจิกายน",
    12: "ธันวาคม",
}

THAI_WEEKDAYS = ["จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์", "อาทิตย์"]

THAI_DIGITS = str.maketrans("0123456789", "๐๑๒๓๔๕๖๗๘๙")
BANGKOK = timezone(timedelta(hours=7))

def thai_date(date : str) -> str:
    y,m,d = date.split('-')
    return f"{int(d)} {THAI_MONTHS[int(m)]} {int(y) + 543}"

def thai_date_full(date : str) -> str:
    y,m,d = date.split('-')
    return f"{int(d)} {THAI_MONTHS_FULL[int(m)]} {int(y) + 543}"

def thai_digits(value) -> str:
    return str(value).translate(THAI_DIGITS)

def thai_weekday(date : str) -> str:
    return THAI_WEEKDAYS[Date.fromisoformat(date).weekday()]


# Thai vowels and tone marks sit above or below a letter and take no width of their own
THAI_MARKS = set("ัิีึืฺุู็่้๊๋์ํ๎")


def fit_width(texts, pt=12) -> float:
    """Column width in cm that fits the longest text at `pt` points of Sarabun, cell padding included.
    shortcut: estimated from the letter count (measured 0.21–0.28 cm a letter, bold ~5% wider), not the real glyphs;
    measure with the font itself if a column ever comes out too tight."""
    letters = max((sum(1 for char in str(text) if char not in THAI_MARKS) for text in texts), default=0)
    return round(letters * 0.27 * pt / 12 + 0.35, 2)



# HarfBuzz draws sara am (U+0E33) as nikhahit (U+0E4D) + sara aa (U+0E32), and WeasyPrint gives that nikhahit no text,
# so ำ copied out of the PDF as junk ("ประจ˸า"). Writing nikhahit + sara aa ourselves, with the nikhahit moved before
# a tone mark as HarfBuzz does (น้ำ -> น ํ ้ า), draws the same glyphs and copies as "ประจํา".
SARA_AM = re.compile(r"([่-๋]?)ำ")


def split_sara_am(html: str) -> str:
    return SARA_AM.sub("ํ\\1า", html)


def main():
    template_name = sys.argv[1]
    data = json.load(sys.stdin)

    env = Environment(loader=FileSystemLoader(TEMPLATES_DIR), autoescape=True)
    env.filters["thai_date"] = thai_date
    env.filters["thai_date_full"] = thai_date_full
    env.filters["thai_digits"] = thai_digits
    env.filters["fit_width"] = fit_width
    env.filters["thai_weekday"] = thai_weekday
    # the letter is dated the day it is printed (the container clock is UTC)
    env.globals["today"] = datetime.now(BANGKOK).date().isoformat()

    html = env.get_template(f"{template_name}.html.j2").render(**data)
    html = split_sara_am(html)
    permitted = URLFetcher(allowed_protocols={"data"})
    pdf_file = HTML(string=html,url_fetcher=permitted).write_pdf()
    sys.stdout.buffer.write(pdf_file)
if __name__ == "__main__":
    main()