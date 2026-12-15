#!/usr/bin/env python3
"""
把隧道的三張 SVG（各 30MB，網頁直接讀會很卡）先算成 3840×2160 的 webp：

  img/upperBodyTwist/tunnel2/layer.webp  樹叢版隧道，中間挖一個柔邊拱形洞（後面那段隧道從洞裡透出來）
  img/upperBodyTwist/tunnel2/vines.webp  藤蔓、樹枝（透明底，不挖洞：它們本來就擋在後面那段前面）
  img/upperBodyTwist/tunnel2/vine_long.png、vine_mid.png  從藤蔓圖切出來的單獨一根，遊戲裡要閃的就是它
  img/upperBodyTwist/tunnel2/vine_branch.png  藤蔓簾掛在上面的那根大樹枝
  img/upperBodyTwist/tunnel2/decor.webp  藤蔓圖拿掉垂下來的藤蔓（只剩樹枝等），當作隧道牆上淡淡的裝飾
  img/upperBodyTwist/tunnel2/end.webp    原圖（含藤蔓、不挖洞）：最裡面那一段，走到最後會放大到滿版

用法（在專案根目錄）：
  python3 js/make_tunnel_layers.py 原圖.svg 樹叢.svg 藤蔓.svg

洞的大小、位置在下面 HOLE；改了要和 js/upperBodyTwist.js 裡的 TUN2.k 一起看
（k = 後一段相對前一段的大小，洞要剛好被後一段的外圈蓋住）。
"""
import os
import subprocess
import sys
import tempfile

from PIL import Image, ImageChops, ImageDraw, ImageFilter

CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
OUT = os.path.join(os.path.dirname(__file__), "..", "img", "upperBodyTwist", "tunnel2")
SCALE = 2  # 1920×1080 的幾倍
VP = (992, 670)  # 隧道盡頭（黑洞中心），1920×1080 座標
# 拱形洞：半寬、從 VP 往上多高、往下多深、柔邊（都是 1920×1080 座標）
HOLE = dict(a=340, top=290, bot=140, feather=18)
# 原圖裡隧道盡頭的黑洞、小徑兩旁的黑色地面其實是「透明」的；
# 一段段疊起來時會透出後面那段的直線邊緣，所以先用深色地面補滿
GROUND = (13, 13, 13, 255)
# 要閃的藤蔓從藤蔓圖哪裡切出來（1920×1080 座標，左、上、右、下）
VINE_CUTS = {"long": (600, 60, 805, 945), "mid": (830, 280, 950, 675), "branch": (1215, 405, 1735, 615)}
# 裝飾層（decor.webp）：藤蔓圖拿掉這幾根垂下來的藤蔓，只留樹枝、小枝、捲捲的藤，才不會跟要閃的藤蔓搞混
DECOR_ERASE = [(600, 60, 805, 945), (830, 280, 950, 675), (1140, 450, 1218, 655)]


def render(svg, png):
    subprocess.run(
        [
            CHROME,
            "--headless=new",
            "--disable-gpu",
            "--hide-scrollbars",
            f"--force-device-scale-factor={SCALE}",
            "--window-size=1920,1080",
            "--default-background-color=00000000",
            f"--screenshot={png}",
            "file://" + os.path.abspath(svg),
        ],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    return Image.open(png).convert("RGBA")


def hole_mask(size):
    s = SCALE
    m = Image.new("L", size, 255)
    d = ImageDraw.Draw(m)
    a, top, bot = HOLE["a"] * s, HOLE["top"] * s, HOLE["bot"] * s
    cx, cy = VP[0] * s, VP[1] * s
    eh = min(a * 0.95, top)  # 拱頂是半個橢圓
    ty = cy - top
    d.pieslice([cx - a, ty, cx + a, ty + 2 * eh], 180, 360, fill=0)  # 只要上半個
    d.rectangle([cx - a, ty + eh, cx + a, cy + bot], fill=0)
    return m.filter(ImageFilter.GaussianBlur(HOLE["feather"] * s))


def main():
    if len(sys.argv) != 4:
        print(__doc__)
        sys.exit(1)
    full_svg, bush_svg, vine_svg = sys.argv[1:]
    os.makedirs(OUT, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        full = render(full_svg, os.path.join(tmp, "full.png"))
        bush = render(bush_svg, os.path.join(tmp, "bush.png"))
        vine = render(vine_svg, os.path.join(tmp, "vine.png"))
    full = Image.alpha_composite(Image.new("RGBA", full.size, GROUND), full)
    bush = Image.alpha_composite(Image.new("RGBA", bush.size, GROUND), bush)
    bush.putalpha(ImageChops.multiply(bush.getchannel("A"), hole_mask(bush.size)))
    bush.save(os.path.join(OUT, "layer.webp"), quality=86, method=6)
    vine.save(os.path.join(OUT, "vines.webp"), quality=90, method=6)
    decor = vine.copy()
    d = ImageDraw.Draw(decor)
    for box in DECOR_ERASE:
        d.rectangle(tuple(v * SCALE for v in box), fill=(0, 0, 0, 0))
    decor.save(os.path.join(OUT, "decor.webp"), quality=90, method=6)
    # 要閃的藤蔓：從藤蔓圖裡切出單獨一根（1920×1080 座標的範圍）
    for name, box in VINE_CUTS.items():
        c = vine.crop(tuple(v * SCALE for v in box))
        c = c.crop(c.getchannel("A").point(lambda x: 255 if x > 8 else 0).getbbox())
        c.save(os.path.join(OUT, f"vine_{name}.png"), optimize=True)
    full.convert("RGB").save(os.path.join(OUT, "end.webp"), quality=86, method=6)
    for f in ("layer.webp", "vines.webp", "decor.webp", "end.webp", "vine_long.png", "vine_mid.png", "vine_branch.png"):
        p = os.path.join(OUT, f)
        print(f"{p}  {os.path.getsize(p) // 1024} KB")


if __name__ == "__main__":
    main()
