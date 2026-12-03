"""Cut a FET room timetable PDF (one room per page) into one PNG per room.

stdin: the PDF bytes. stdout: JSON [{"room": "ม.1/1", "png": "<base64>"}], one entry per page with a room name.
The room name is the page's own text line "ม.1/1"; the crop is the table and its title, without the signatures below.
"""

import base64
import json
import re
import sys

import pymupdf

ROOM_LINE = re.compile(r"ม\.\s*(\d+)\s*/\s*(\d+)")
DPI = 200


def table_clip(page):
    """The table (every drawing except the white page background) plus the title lines above it."""
    table = pymupdf.Rect()
    for drawing in page.get_drawings():
        if drawing["rect"].width < page.rect.width * 0.9:
            table |= drawing["rect"]
    if table.is_empty:
        return page.rect
    title_top = min((word[1] for word in page.get_text("words") if word[3] <= table.y0 + 1), default=table.y0)
    return pymupdf.Rect(table.x0 - 6, title_top - 6, table.x1 + 6, table.y1 + 6) & page.rect


def main():
    doc = pymupdf.open(stream=sys.stdin.buffer.read(), filetype="pdf")
    rooms = []
    for page in doc:
        # the room name is a line of its own, e.g. "ม.1/1" (other lines may mention a room inside longer text)
        match = next((ROOM_LINE.fullmatch(line.strip()) for line in page.get_text().splitlines() if ROOM_LINE.fullmatch(line.strip())), None)
        if not match:
            continue
        png = page.get_pixmap(dpi=DPI, clip=table_clip(page)).tobytes("png")
        rooms.append({"room": f"ม.{match[1]}/{match[2]}", "png": base64.b64encode(png).decode("ascii")})
    json.dump(rooms, sys.stdout)


if __name__ == "__main__":
    main()
