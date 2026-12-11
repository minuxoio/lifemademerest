#!/usr/bin/env python3
"""
猴子轉身的過渡畫面產生器
------------------------------------------------------------
把 img/upperBodyTwist/back.svg（正背面）和 img/upperBodyTwist/backTurnLeft.svg、img/upperBodyTwist/backTurnRight.svg
（兩張側轉）依「身體部位」一點一點內插，產生中間的過渡畫面，
存到 img/upperBodyTwist/turn/，遊戲會依轉身角度一格一格換，不再是兩張圖整片淡入淡出。

三張 SVG 裡每個部位的 <g id="..."> 名字要一樣（右腳、左腳、左手、右手、身體、
頭、左耳、右耳、尾巴、蓮葉帽），才對得起來。

換了猴子的圖之後，在專案根目錄執行一次：
    python3 js/makeTurnFrames.py
不需要另外安裝任何套件。
"""
import math
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.join(HERE, "..", "img", "upperBodyTwist")
OUT = os.path.join(ASSETS, "turn")

STEPS = 8          # 正背面到側轉之間要幾張過渡畫面
SAMPLES = 360      # 每個部位的輪廓取幾個點（越多越圓滑，檔案越大）

# 每張圖兩隻腳中間的 x（拿來對齊，轉身時腳不會滑動）；身體一律貼齊圖的下緣
# 由「左腳」「右腳」腳底的位置自動算出來

# 所有畫面共用的畫框（以兩腳中間、圖的下緣為原點）
BOX = (-235.0, -590.0, 470.0, 610.0)   # x, y, w, h

NUM = r"[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?"


# ---------------- 讀 SVG 的 path ----------------
def tokens(d):
    for m in re.finditer(r"([MmCcSsQqTtLlHhVvZzAa])|(" + NUM + ")", d):
        yield m.group(1) or float(m.group(2))


def to_segments(d):
    """把 path 的 d 轉成一串絕對座標的三次貝茲曲線 [(p0,p1,p2,p3), ...]"""
    toks = list(tokens(d))
    i = 0
    cmd = None
    cur = (0.0, 0.0)
    start = (0.0, 0.0)
    last_c2 = None   # 上一段三次曲線的第二控制點（給 S 用）
    last_q = None    # 上一段二次曲線的控制點（給 T 用）
    segs = []

    def num():
        nonlocal i
        v = toks[i]
        i += 1
        return v

    def line(a, b):
        return (a, (a[0] + (b[0] - a[0]) / 3, a[1] + (b[1] - a[1]) / 3),
                (a[0] + (b[0] - a[0]) * 2 / 3, a[1] + (b[1] - a[1]) * 2 / 3), b)

    while i < len(toks):
        if isinstance(toks[i], str):
            cmd = toks[i]
            i += 1
            if cmd in "Zz":
                if cur != start:
                    segs.append(line(cur, start))
                cur = start
                last_c2 = last_q = None
                continue
        rel = cmd.islower()
        ox, oy = cur if rel else (0.0, 0.0)
        C = cmd.upper()
        if C == "M":
            cur = (ox + num(), oy + num())
            start = cur
            cmd = "l" if rel else "L"   # M 後面接的座標當作 L
            last_c2 = last_q = None
        elif C == "L":
            p = (ox + num(), oy + num())
            segs.append(line(cur, p))
            cur = p
            last_c2 = last_q = None
        elif C == "H":
            p = ((cur[0] if rel else 0) + num(), cur[1])
            segs.append(line(cur, p))
            cur = p
            last_c2 = last_q = None
        elif C == "V":
            p = (cur[0], (cur[1] if rel else 0) + num())
            segs.append(line(cur, p))
            cur = p
            last_c2 = last_q = None
        elif C == "C":
            c1 = (ox + num(), oy + num())
            c2 = (ox + num(), oy + num())
            p = (ox + num(), oy + num())
            segs.append((cur, c1, c2, p))
            last_c2, cur, last_q = c2, p, None
        elif C == "S":
            c1 = (2 * cur[0] - last_c2[0], 2 * cur[1] - last_c2[1]) if last_c2 else cur
            c2 = (ox + num(), oy + num())
            p = (ox + num(), oy + num())
            segs.append((cur, c1, c2, p))
            last_c2, cur, last_q = c2, p, None
        elif C in "QT":
            if C == "Q":
                q = (ox + num(), oy + num())
            else:
                q = (2 * cur[0] - last_q[0], 2 * cur[1] - last_q[1]) if last_q else cur
            p = (ox + num(), oy + num())
            c1 = (cur[0] + 2 / 3 * (q[0] - cur[0]), cur[1] + 2 / 3 * (q[1] - cur[1]))
            c2 = (p[0] + 2 / 3 * (q[0] - p[0]), p[1] + 2 / 3 * (q[1] - p[1]))
            segs.append((cur, c1, c2, p))
            last_q, cur, last_c2 = q, p, None
        else:
            raise ValueError("不支援的 path 指令：" + cmd)
    # 結尾有 Z，或終點回到起點，都算封閉的形狀
    closed = bool(re.search(r"[Zz]\s*$", d.strip())) or (
        bool(segs) and math.dist(segs[0][0], segs[-1][3]) < 0.5)
    return segs, closed


def bez(s, t):
    (x0, y0), (x1, y1), (x2, y2), (x3, y3) = s
    u = 1 - t
    return (u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3,
            u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3)


def sample(d, n):
    """沿著輪廓等距離取 n 個點"""
    segs, closed = to_segments(d)
    dense = []
    for s in segs:
        for k in range(40):
            dense.append(bez(s, k / 40))
    dense.append(segs[-1][3])
    acc = [0.0]
    for a, b in zip(dense, dense[1:]):
        acc.append(acc[-1] + math.dist(a, b))
    total = acc[-1]
    out = []
    j = 0
    count = n if closed else n - 1
    for k in range(n):
        target = total * k / count
        while j < len(acc) - 2 and acc[j + 1] < target:
            j += 1
        seg = acc[j + 1] - acc[j] or 1
        t = (target - acc[j]) / seg
        a, b = dense[j], dense[j + 1]
        out.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
    return out, closed


def area(pts):
    return sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(pts, pts[1:] + pts[:1])) / 2


def centroid(pts):
    return (sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts))


def match(a, b, closed):
    """把 b 的點重新排序，讓 b 的第 i 點對到 a 的第 i 點（起點、方向對齊）"""
    if not closed:
        cost = lambda q: sum(math.dist(p, r) for p, r in zip(a, q))
        return b if cost(b) <= cost(b[::-1]) else b[::-1]
    if (area(a) > 0) != (area(b) > 0):
        b = b[::-1]
    ca, cb = centroid(a), centroid(b)
    a0 = [(x - ca[0], y - ca[1]) for x, y in a]
    b0 = [(x - cb[0], y - cb[1]) for x, y in b]
    n = len(a)
    best, best_k = None, 0
    for k in range(0, n, 2):
        c = sum((a0[i][0] - b0[(i + k) % n][0]) ** 2 + (a0[i][1] - b0[(i + k) % n][1]) ** 2
                for i in range(0, n, 3))
        if best is None or c < best:
            best, best_k = c, k
    return b[best_k:] + b[:best_k]


# ---------------- 讀整張 SVG ----------------
# 最內層、有 id 的 <g>（裡面不再包 <g>）＝一個身體部位
PART_RE = re.compile(r'(<g\b[^>]*\bid="([^"]+)"[^>]*>)((?:(?!<g\b)[\s\S])*?)(</g>)')


def load(name):
    text = open(os.path.join(ASSETS, name), encoding="utf-8").read()
    vb = [float(v) for v in re.search(r'viewBox="([^"]*)"', text).group(1).split()]
    raw = {}
    for m in PART_RE.finditer(text):
        pid, body = m.group(2), m.group(3)
        d = re.search(r'\sd="([^"]*)"', body)
        if not d:
            continue
        pts, closed = sample(d.group(1), SAMPLES)
        # 有填色的形狀（頭、耳朵）就算 path 沒寫 Z，看起來也是封閉的；只有尾巴這種線條才是開放的
        first = re.search(r"<path\b[^>]*>", body).group(0)
        if not closed and not re.search(r"fill:\s*none", first):
            closed = True
        raw[pid] = (pts, closed)
    h = vb[3]
    feet = []
    for leg in ("左腳", "右腳"):
        low = [x for x, y in raw[leg][0] if y > h - 12]
        feet.append(sum(low) / len(low))
    fx = sum(feet) / 2
    # 換到共用座標：兩腳中間為 x=0，圖的下緣為 y=0
    parts = {pid: ([(x - fx, y - h) for x, y in pts], closed) for pid, (pts, closed) in raw.items()}
    return {"name": name, "text": text, "vb": vb, "fx": fx, "parts": parts}


def swing(a, b, e, body_c):
    """尾巴這種開放的線：以根部為軸轉過去（長度不變），不會在中間縮成一小截"""
    if math.dist(a[-1], body_c) < math.dist(a[0], body_c):
        a, b = a[::-1], b[::-1]
    ra, rb = a[0], b[0]
    root = (ra[0] + (rb[0] - ra[0]) * e, ra[1] + (rb[1] - ra[1]) * e)
    out = []
    for (ax, ay), (bx, by) in zip(a, b):
        va, vb = (ax - ra[0], ay - ra[1]), (bx - rb[0], by - rb[1])
        la, lb = math.hypot(*va), math.hypot(*vb)
        ta, tb = math.atan2(va[1], va[0]), math.atan2(vb[1], vb[0])
        dt = (tb - ta + math.pi) % (2 * math.pi) - math.pi
        t, l = ta + dt * e, la + (lb - la) * e
        out.append((root[0] + math.cos(t) * l, root[1] + math.sin(t) * l))
    return out


def poly(pts, closed, dx, dy):
    s = "M" + " L".join(f"{x + dx:.2f},{y + dy:.2f}" for x, y in pts)
    return s + ("Z" if closed else "")


def frame(template, shapes, extra=None):
    """以 template 這張 SVG 為底（圖層順序、漸層、濾鏡都用它的），換掉每個部位的形狀
    extra：只有這張圖才有的部位（例如側面的臉）→ (dx, dy, 不透明度)，跟著頭移動、慢慢淡入"""
    fx, h = template["fx"], template["vb"][3]
    text = template["text"]
    if shapes:
        def repl(m):
            pid = m.group(2)
            if extra and pid in extra:
                dx, dy, op = extra[pid]
                g = re.sub(r'\sopacity="[^"]*"', "", m.group(1))
                g = g[:-1] + f' opacity="{op:.3f}" transform="translate({dx:.2f} {dy:.2f})">'
                return g + m.group(3) + m.group(4)
            if pid not in shapes:
                return m.group(0)
            pts, closed = shapes[pid]
            d = poly(pts, closed, fx, h)
            body = re.sub(r'(\sd=")[^"]*(")', lambda mm: mm.group(1) + d + mm.group(2), m.group(3))
            return m.group(1) + body + m.group(4)
        text = PART_RE.sub(repl, text)
    # 統一畫框，原圖整個移到「兩腳中間 = 0、下緣 = 0」
    x, y, w, hh = BOX
    text = re.sub(r'viewBox="[^"]*"', f'viewBox="{x} {y} {w} {hh}"', text, count=1)
    text = re.sub(r'(<svg\b[^>]*?)\swidth="[^"]*"', rf'\1 width="{w}"', text, count=1)
    text = re.sub(r'(<svg\b[^>]*?)\sheight="[^"]*"', rf'\1 height="{hh}"', text, count=1)
    text = text.replace("</defs>", f'</defs><g transform="translate({-fx} {-h})">', 1)
    text = text.replace("</svg>", "</g></svg>")
    return text


def main():
    os.makedirs(OUT, exist_ok=True)
    back = load("back.svg")
    for side_name, tag in (("backTurnLeft.svg", "L"), ("backTurnRight.svg", "R")):
        side = load(side_name)
        ids = [k for k in back["parts"] if k in side["parts"]]
        missing = set(back["parts"]) ^ set(side["parts"])
        if missing:
            print("  注意：這些部位只在其中一張圖裡，過渡時不會變形：", ", ".join(sorted(missing)))
        pairs = {}
        for k in ids:
            a, closed = back["parts"][k]
            b, _ = side["parts"][k]
            pairs[k] = (a, match(a, b, closed), closed)
        for i in range(STEPS + 2):
            p = i / (STEPS + 1)
            # 先慢後快再慢，轉身的動作比較自然
            e = p * p * (3 - 2 * p)
            if i == 0:
                svg = frame(back, None)
            elif i == STEPS + 1:
                svg = frame(side, None)
            else:
                body_c = centroid(back["parts"]["身體"][0]) if "身體" in back["parts"] else (0, -250)
                shapes = {k: ([(ax + (bx - ax) * e, ay + (by - ay) * e)
                               for (ax, ay), (bx, by) in zip(a, b)] if closed
                              else swing(a, b, e, body_c), closed)
                          for k, (a, b, closed) in pairs.items()}
                # 前半段用正背面的圖層順序，後半段用側轉的（耳朵、尾巴前後遮擋才對）
                extra = None
                if p >= 0.5 and "頭" in shapes:
                    hc = centroid(shapes["頭"][0])
                    sc = centroid(side["parts"]["頭"][0])
                    op = (p - 0.5) / 0.5
                    extra = {k: (hc[0] - sc[0], hc[1] - sc[1], op * op)
                             for k in side["parts"] if k not in back["parts"]}
                svg = frame(back if p < 0.5 else side, shapes, extra)
            path = os.path.join(OUT, f"turn{tag}{i:02d}.svg")
            open(path, "w", encoding="utf-8").write(svg)
        print(f"{side_name} → img/upperBodyTwist/turn/turn{tag}00～{STEPS + 1:02d}.svg")


if __name__ == "__main__":
    main()
