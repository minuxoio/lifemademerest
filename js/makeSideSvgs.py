#!/usr/bin/env python3
"""
側轉猴子圖產生器
------------------------------------------------------------
讀 img/upperBodyTwist/backSideSrc.svg（Illustrator 畫的側轉猴子，臉朝畫面左邊），
套上 back.svg 的質感（漸層、光暈、雜訊），部位改成跟 back.svg 一樣的名字，輸出：
    img/upperBodyTwist/backTurnLeft.svg   原圖方向
    img/upperBodyTwist/backTurnRight.svg  左右翻轉
之後再跑 makeTurnFrames.py 產生轉身的過渡畫面。

backSideSrc.svg 裡要有這些 id（Illustrator 匯出時用圖層名稱當 id）：
    leg-R-f4-b-s4（後面那隻腳）、leg-R-f4-s4（前面那隻腳）、torso-side（身體）、
    arm-L-f3-s3（看得到的手）、tail-side（尾巴）、leaf-hat-f3-s3（蓮葉帽）
沒有 id 的：灰色大圓＝頭、白色＝臉、深灰圓角長條＝耳朵
側面看不到的那隻手、那隻耳朵，會自動藏在身體、頭的後面，轉身時從背面慢慢縮進去。

在專案根目錄執行：
    python3 js/makeSideSvgs.py
    python3 js/makeTurnFrames.py
"""
import math
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from makeTurnFrames import ASSETS, PART_RE, to_segments, sample, centroid  # noqa: E402

SRC = "backSideSrc.svg"
FACE_STYLE = "fill: #f4f4f0; fill-opacity: 1; stroke: none;"
# 側面那隻手疊在身體前面，要比身體深一點才看得出來（原圖也是手比身體深）
ARM_GRAD = ('<linearGradient id="side_arm" x1="0.6" y1="0" x2="0.4" y2="1">'
            '<stop offset="0" stop-color="#7c7c7c"/><stop offset="1" stop-color="#2c2c2c"/></linearGradient>')


def read(name):
    return open(os.path.join(ASSETS, name), encoding="utf-8").read()


def src_shapes():
    text = read(SRC)
    vb = [float(v) for v in re.search(r'viewBox="([^"]*)"', text).group(1).split()]
    shapes = {}
    for m in re.finditer(r"<path\b([^>]*)/?>", text):
        attrs = m.group(1)
        d = re.search(r'\sd="([^"]*)"', attrs).group(1)
        pid = re.search(r'\sid="([^"]*)"', attrs)
        cls = re.search(r'\sclass="([^"]*)"', attrs)
        key = pid.group(1) if pid else "?" + (cls.group(1) if cls else "")
        shapes.setdefault(key, d)  # 同一種沒 id 的只取第一個
    get = lambda k: to_segments(shapes[k])[0]
    return vb, {
        "backLeg": get("leg-R-f4-b-s4"),
        "frontLeg": get("leg-R-f4-s4"),
        "torso": get("torso-side"),
        "arm": get("arm-L-f3-s3"),
        "tail": get("tail-side"),
        "hat": get("leaf-hat-f3-s3"),
        "head": get("?cls-2"),
        "face": get("?cls-4"),
        "ear": get("?cls-5"),
    }


# ---------- 幾何小工具（形狀都用絕對座標的三次貝茲段表示） ----------
def move(segs, dx, dy):
    return [tuple((x + dx, y + dy) for x, y in s) for s in segs], segs_closed(segs)


def segs_closed(segs):
    return math.dist(segs[0][0], segs[-1][3]) < 0.5


def mirror(segs, w):
    return [tuple((w - x, y) for x, y in s) for s in segs]


def to_d(segs, closed):
    out = [f"M{segs[0][0][0]:.2f},{segs[0][0][1]:.2f}"]
    for _, c1, c2, p in segs:
        out.append(f"C{c1[0]:.2f},{c1[1]:.2f} {c2[0]:.2f},{c2[1]:.2f} {p[0]:.2f},{p[1]:.2f}")
    return "".join(out) + ("Z" if closed else "")


def inside(pt, poly):
    x, y = pt
    hit = False
    for (x1, y1), (x2, y2) in zip(poly, poly[1:] + poly[:1]):
        if (y1 > y) != (y2 > y) and x < x1 + (y - y1) * (x2 - x1) / (y2 - y1):
            hit = not hit
    return hit


def hide_behind(segs, cover, toward):
    """把 segs 縮小、移到 cover 裡面（整個被 cover 擋住），放在 toward 那一側"""
    cpts, _ = sample(to_d(cover, True), 240)
    cc = centroid(cpts)
    for s in (0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.2):
        for f in (0.6, 0.45, 0.3, 0.15, 0.0):
            # 目標中心：cover 的中心往 toward 偏一點
            tx = cc[0] + (toward[0] - cc[0]) * f
            ty = cc[1] + (toward[1] - cc[1]) * f
            pts, _ = sample(to_d(segs, segs_closed(segs)), 120)
            sc = centroid(pts)
            tr = lambda p: (tx + (p[0] - sc[0]) * s, ty + (p[1] - sc[1]) * s)
            if all(inside(tr(p), cpts) for p in pts):
                return [tuple(tr(p) for p in seg) for seg in segs]
    raise SystemExit("找不到可以藏起來的位置")


def foot_x(segs_a, segs_b, h):
    xs = []
    for segs in (segs_a, segs_b):
        pts, _ = sample(to_d(segs, True), 240)
        low = [p for p in pts if p[1] > h - 12]
        xs.append(sum(p[0] for p in low) / len(low))
    return (xs[0] + xs[1]) / 2


# ---------- 用 back.svg 當樣式模板 ----------
def back_template():
    text = read("back.svg")
    head_end = text.index("<g><g><g ")
    tail_start = text.rindex("</g></svg>")
    parts = {m.group(2): m.group(0) for m in PART_RE.finditer(text)}
    return text[:head_end], parts, text[tail_start:]


def put_d(group, d):
    return re.sub(r'(\sd=")[^"]*(")', lambda m: m.group(1) + d + m.group(2), group)


def build(vb, sh, w, flip):
    """sh：部位名 → (segs, closed)；flip=True 時左右翻、左右名字對調"""
    head, tpl, tail = back_template()
    head = re.sub(r'viewBox="[^"]*"', f'viewBox="0 0 {vb[2]} {vb[3]}"', head, count=1)
    head = re.sub(r'(<svg\b[^>]*?)\swidth="[^"]*"', rf'\1 width="{vb[2]}"', head, count=1)
    head = re.sub(r'(<svg\b[^>]*?)\sheight="[^"]*"', rf'\1 height="{vb[3]}"', head, count=1)
    swap = {"左": "右", "右": "左"}
    # 由後往前畫：藏起來的手、耳朵先畫，才會被身體、頭擋住
    # 腳、尾巴都畫在身體後面，接縫才不會露出來
    order = ["右手", "右耳", "左腳", "右腳", "尾巴", "頭", "蓮葉帽", "身體", "臉", "左耳", "左手"]
    head = head.replace("</defs>", ARM_GRAD + "</defs>", 1)
    body = []
    for name in order:
        segs, closed = sh[name]
        if flip:
            segs = mirror(segs, w)
        out_name = swap.get(name[0], name[0]) + name[1:] if flip and name[0] in swap else name
        d = to_d(segs, closed)
        if name == "臉":
            g = (f'<g id="{name}" data-name="{name}" opacity="1">'
                 f'<path d="{d}" style="{FACE_STYLE}"/></g>')
        else:
            g = put_d(tpl[out_name], d)
            if name == "左手":
                g = re.sub(r"fill: url\([^)]*\)", "fill: url(&quot;#side_arm&quot;)", g)
        body.append(f"<g><g>{g}</g></g>")
    return head + "".join(body) + tail


def main():
    vb, s = src_shapes()
    w, h = vb[2], vb[3]
    C = lambda segs: (segs, segs_closed(segs))
    # 看得到的手在畫面左邊 → 對到 back.svg 的「左手」；腳、耳朵也一樣用左右位置對
    back_leg_left = centroid(sample(to_d(s["backLeg"], True), 60)[0])[0] < \
        centroid(sample(to_d(s["frontLeg"], True), 60)[0])[0]
    legs = {"左腳": s["backLeg"], "右腳": s["frontLeg"]} if back_leg_left else \
           {"左腳": s["frontLeg"], "右腳": s["backLeg"]}
    head_pts = sample(to_d(s["head"], True), 60)[0]
    hx = max(p[0] for p in head_pts)
    torso_pts = sample(to_d(s["torso"], True), 60)[0]
    tx = max(p[0] for p in torso_pts)
    sh = {
        "頭": C(s["head"]),
        "臉": C(s["face"]),
        "左耳": C(s["ear"]),
        "右耳": C(hide_behind(s["ear"], s["head"], (hx, centroid(head_pts)[1]))),
        "身體": C(s["torso"]),
        "左手": C(s["arm"]),
        "右手": C(hide_behind(s["arm"], s["torso"], (tx, centroid(torso_pts)[1]))),
        "尾巴": C(s["tail"]),
        "蓮葉帽": C(s["hat"]),
        **{k: C(v) for k, v in legs.items()},
    }
    fx = foot_x(legs["左腳"], legs["右腳"], h)
    open(os.path.join(ASSETS, "backTurnLeft.svg"), "w", encoding="utf-8").write(build(vb, sh, w, False))
    open(os.path.join(ASSETS, "backTurnRight.svg"), "w", encoding="utf-8").write(build(vb, sh, w, True))
    print("backTurnLeft.svg、backTurnRight.svg 完成")
    print(f'兩腳中間 x：backTurnLeft.svg = {fx:.1f}，backTurnRight.svg = {w - fx:.1f}'
          "（makeTurnFrames.py 會自己算，不用手動改）")


if __name__ == "__main__":
    main()
