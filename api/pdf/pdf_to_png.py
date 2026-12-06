"""Turn every page of a PDF into PNGs: a sharp one and a small preview (for LINE image messages).

stdin: the PDF bytes. argv: full DPI, preview DPI.
stdout: JSON [{"full": "<base64>", "preview": "<base64>"}], one entry per page.
"""

import base64
import json
import sys

import pymupdf


def png(page, dpi):
    return base64.b64encode(page.get_pixmap(dpi=dpi).tobytes("png")).decode("ascii")


def main():
    full_dpi, preview_dpi = int(sys.argv[1]), int(sys.argv[2])
    doc = pymupdf.open(stream=sys.stdin.buffer.read(), filetype="pdf")
    json.dump([{"full": png(page, full_dpi), "preview": png(page, preview_dpi)} for page in doc], sys.stdout)


if __name__ == "__main__":
    main()
