#!/usr/bin/env python3
"""
把很大的 SVG（例如 Illustrator 輸出、裡面包了點陣圖的 30MB 檔）先算成 webp，網頁讀起來才不會卡。

用法（在 upperBodyTwist/ 底下）：
  python3 tools/svg_to_webp.py 瀑布.svg assets/waterfall2.webp
預設輸出 3840×2160（1920×1080 的兩倍）。
"""
import os
import subprocess
import sys
import tempfile

from PIL import Image

CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"


def main():
    if len(sys.argv) != 3:
        print(__doc__)
        sys.exit(1)
    src, out = sys.argv[1:]
    with tempfile.TemporaryDirectory() as tmp:
        png = os.path.join(tmp, "out.png")
        subprocess.run(
            [CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars",
             "--force-device-scale-factor=2", "--window-size=1920,1080",
             "--default-background-color=000000ff", f"--screenshot={png}",
             "file://" + os.path.abspath(src)],
            check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        )
        Image.open(png).convert("RGB").save(out, quality=86, method=6)
    print(f"{out}  {os.path.getsize(out) // 1024} KB")


if __name__ == "__main__":
    main()
