import io
import os
import re
import sys
import json
import math
import time
import random
import datetime
import threading
import subprocess
from collections import deque

# ==================== 🎨 色票（全部的顏色都從這裡拿）====================
INK   = (20, 20, 22)       # 墨黑
PAPER = (246, 244, 239)    # 米白
MIST  = (196, 196, 192)    # 霧灰（次要文字）

MACARON = {
    "pink":     (247, 200, 210),
    "mint":     (190, 232, 214),
    "lavender": (216, 206, 242),
    "butter":   (251, 236, 178),
    "sky":      (196, 223, 245),
}

# ==================== 🎨 設定區（只要改這裡）====================
CONFIG = {
    # ----------------------------------------------------------
    # ⏰ 觸發條件（可以放好幾個，任何一個達成就跳出彈窗）
    # ----------------------------------------------------------
    #   每個條件都有自己的 "texts"，會填進下面畫面元素裡的 {title} {message} {alert_title}
    #   沒寫的就用 "default_texts" 的。文字裡也可以放這些會自動換成數字的小標籤：
    #     {count}   次數（按鍵、滑鼠、中英切換、快捷鍵）
    #     {minutes} 分鐘數（螢幕時間）
    #     {time}    現在幾點（深夜還在用）
    #     {battery} 目前電量
    #     {device}  藍牙耳機名稱
    #
    #   "within": 秒數  → 要在這麼多秒內達到次數才算（None = 一直累積，直到跳出彈窗才歸零）
    #   "name"          → 只是給你自己看的名字，預覽時會列出來
    #
    #   進階：某個條件想要完全不同的版面，可以在那個條件裡直接放 "layer1": [...] / "layer2": [...]
    #         想要不同的網址，放 "link_url": "..."
    #
    #   👀 預覽：python3 backgroundTrackerLegacy.py preview      ← 列出所有條件的編號
    #           python3 backgroundTrackerLegacy.py preview 3    ← 直接看第 3 個條件的彈窗
    # ----------------------------------------------------------
    "triggers": [
        # ---------- ⌨️ 鍵盤 ----------
        {"name": "Enter 鍵", "type": "key_count", "key": "enter", "count": 5, "within": None,
         "texts": {"message": "你已經按了太多次 Enter 鍵了，\n要不要也Enter休行了？"}},

        {"name": "刪除鍵", "type": "key_count", "key": ["backspace", "delete"], "count": 30, "within": None,
         "texts": {"message": "盡刪些什麼呢，\n讓腦袋也清空休行一下？"}},

        {"name": "空白鍵", "type": "key_count", "key": "space", "count": 50, "within": None,
         "texts": {"message": "空白鍵按了好多次，\n讓腦袋也留點空白？"}},

        # methods："source" = 偵測輸入法真的換了（Caps Lock / Ctrl+空白鍵 / 地球鍵 切換都算）
        #          "shift_tap" = 單按一下 Shift（注音輸入法裡切中英文用的）
        {"name": "中英切換", "type": "input_switch", "methods": ["source", "shift_tap"],
         "count": 20, "within": None,
         "texts": {"message": "中英切換了 {count} 次，\n腦袋也切換一下吧？"}},

        # 快捷鍵：按住 Cmd 或 Ctrl 再按其他鍵，就算一次
        # modifiers：["cmd"] 只算 Cmd、["ctrl"] 只算 Ctrl、兩個都放 = 都算
        # keys：只算這些字母，例如 ["c", "v", "z"]（空的 = 任何鍵都算）
        {"name": "Cmd / Ctrl 快捷鍵", "type": "shortcut", "modifiers": ["cmd", "ctrl"], "keys": [],
         "count": 80, "within": None,
         "texts": {"message": "複製貼上和返回已經按了 {count} 次，\n人生沒有捷徑也無法重新，不如休行一下吧？"}},

        # ---------- 🖱️ 滑鼠 ----------
        {"name": "滑鼠左鍵", "type": "mouse_click", "button": "left", "count": 300, "within": None,
         "texts": {"message": "滑鼠左鍵已經點了 {count} 下，\n讓手指休行一下？"}},

        {"name": "滑鼠右鍵", "type": "mouse_click", "button": "right", "count": 30, "within": None,
         "texts": {"message": "右鍵按了好多次，\n讓手指休行一下？"}},

        # ---------- 🖥️ 螢幕時間 ----------
        # 螢幕連續亮著多久；中間如果螢幕關掉、鎖定、或 break_minutes 分鐘都沒碰電腦，就重新計算
        {"name": "螢幕連續開啟", "type": "screen_on", "minutes": 50, "break_minutes": 5,
         "texts": {"message": "螢幕已經連續亮了 {minutes} 分鐘，\n眼睛想休行了吧？"}},

        # 螢幕亮著，但多久沒碰鍵盤滑鼠
        {"name": "螢幕開著沒動", "type": "screen_idle", "minutes": 10,
         "texts": {"message": "螢幕亮著卻 {minutes} 分鐘沒動了，\n該不會已經在休行了？"}},

        # 深夜還在用：start ~ end 之間，每 every_minutes 分鐘算一次（每一段只跳一次）
        # 「還在用」= 螢幕亮著，而且最近 active_minutes 分鐘內有碰鍵盤滑鼠
        # 那一段時間都沒在用就不跳；等你回來用電腦，在下一段開始時才跳
        {"name": "深夜還在用", "type": "late_night", "start": "01:00", "end": "06:00",
         "every_minutes": 30, "active_minutes": 2,
         "texts": {"message": "欸已經 {time} 了餒，\n還不睡的話來休行一下？"}},

        # ---------- 🔋 電量（降到以下時跳一次，充回去以上才會再跳）----------
        # only_on_battery: True = 插著電的時候不跳
        {"name": "電量 75%", "type": "battery", "below": 75, "only_on_battery": True,
         "texts": {"message": "電量剩下 {battery}%，\n那你的電量呢？"}},

        {"name": "電量 50%", "type": "battery", "below": 50, "only_on_battery": True,
         "texts": {"message": "電量還剩 {battery}%，\n電腦跟你都該充電了！"}},

        # ---------- 🎧 藍牙耳機（戴上的那一刻跳）----------
        # require_in_ear: True  = 耳機連著「而且」Mac 的聲音正從耳機出來才算
        #                         （AirPods 有入耳偵測，戴上時聲音會切過去、拿下來會切回喇叭）
        #                 False = 只要藍牙連上就算
        # minor_types：哪些種類算耳機；names：只認名字裡有這些字的裝置（空的 = 不限）
        # 🔍 檢查戴上／拿下有沒有被偵測到：python3 backgroundTrackerLegacy.py earbuds
        {"name": "戴上藍牙耳機", "type": "bluetooth", "require_in_ear": True,
         "minor_types": ["Headphones", "Headset"], "names": [],
         "fire_if_already_connected": False,
         "texts": {"message": "戴上「{device}」了，\n來用它們休行一下吧。"}},
    ],

    # 條件沒有自己寫的文字，就用這裡的
    "default_texts": {
        "title": "該休行了！",
        "message": "準備好休行了？",
        "alert_title": "真的不休行？",
    },

    # ----------------------------------------------------------
    # 🌫️ 背景與轉場
    # ----------------------------------------------------------
    "fade_ms": 900,                 # 淡入淡出時間（毫秒）
    "blur_radius": 22,              # 第一層背景模糊程度（越大越看不清後面的畫面）
    "bg_tint": (14, 14, 16, 150),   # 蓋在模糊背景上的墨色（最後一個數字 = 濃度 0~255）
    "vignette_strength": 150,       # 四周暗角深淺（0 = 沒有）
    "noise_img": "../img/backgroundTracker/noise.png",       # 噪點圖（不要就填 None）
    "noise_flicker": False,         # True = 噪點會微微跳動
    "glass_opacity": 0.6,           # 第二層玻璃背景的不透明度（0~1）
    "glass_brightness": 0.85,
    "bg_fallback_color": (25, 25, 30),

    # ----------------------------------------------------------
    # 🫧 漂浮的馬卡龍小光點
    # ----------------------------------------------------------
    "particles": {
        "count": 0,                        # 數量（0 = 關掉）
        "colors": list(MACARON.values()),
        "radius": (2, 7),                  # 大小範圍
        "speed": (6, 18),                  # 往上飄的速度（像素/秒）
        "alpha": (40, 130),                # 透明度範圍
    },

    # ----------------------------------------------------------
    # ✨ 進場動畫：每個元素依序淡入、往上浮
    # ----------------------------------------------------------
    "enter_delay": 0.15,    # 畫面開始後多久開始進場（秒）
    "enter_stagger": 0.10,  # 每個元素之間的間隔（秒）
    "enter_duration": 0.8,  # 每個元素進場花多久（秒）
    "enter_rise": 18,       # 從下方多少像素浮上來

    # ----------------------------------------------------------
    # 🔤 字體
    #   填「字體名稱」→ 用 Mac 已安裝的字體（例如 "Momochidori Wide Medium"）
    #   填「.ttf / .otf 檔名」→ 用資料夾裡的字體檔
    #   查名稱：python3 backgroundTrackerLegacy.py fonts zevhei
    # ----------------------------------------------------------
    "default_font": "ZevHeiTC-N",
    "fallback_font": "rg_font.ttf",

    # ----------------------------------------------------------
    # 📐 字型規範（跟 xiuxingFrame.css 的「字型設定」一樣）
    #   數字都照 1920 寬的設計稿寫，畫面會依螢幕寬度等比縮放（跟網頁的 --u 一樣）
    #     size     字級            weight  粗細 200–900      width  寬度 75–125
    #     tracking 字距（千分之一個字寬，跟設計軟體的「距 135」一樣）
    #     leading  行距（px，例如 24 字配 34 行距）
    #   按鈕另外有：min_width 最小寬度、height 高度、pad_x 左右留白
    #
    #   元素寫 "style": "title" 就會套用；元素自己寫的會蓋過樣式
    # ----------------------------------------------------------
    "design_width": 1920,      # None = 不縮放，數字直接當 px
    "text_styles": {
        # 標題：60pt 粗400 寬125 距135
        "title":  {"font": "ZevHeiTC-N", "size": 60, "weight": 400, "width": 125, "tracking": 135},
        # 內文：24pt 粗350 寬100 距100 行距34pt
        "body":   {"font": "ZevHeiTC-N", "size": 24, "weight": 350, "width": 100, "tracking": 100, "leading": 34},
        # 按鈕：規範還沒定，先跟 xiuxing-frame 網頁的按鈕一樣（26pt 粗400 距300）
        "button": {"font": "ZevHeiTC-N", "size": 26, "weight": 400, "width": 100, "tracking": 300,
                   "min_width": 270, "height": 80, "pad_x": 44},
    },

    # ----------------------------------------------------------
    # 🧩 畫面元素（越下面的疊越上層）
    #
    #   文字裡的 {title} {message} {alert_title} 會換成「觸發的那個條件」的文字
    #   x, y = 離螢幕正中央多遠（x 正數往右、y 正數往下）
    #
    #   圖片  {"img": 檔名, "width": 寬, "x": 0, "y": 0}
    #   文字  {"text": 內容, "style": "title" / "body" / "button", "size": 字級, "color": 顏色,
    #          "align": "center", "x": 0, "y": 0}
    #          字型細節（font、weight、width、tracking、leading）也可以直接寫在元素裡蓋過樣式
    #          舊寫法 "letter_spacing": px、"line_height": 倍數 也還能用
    #   圓點  {"dots": [顏色, 顏色, ...], "size": 半徑, "gap": 間距, "x": 0, "y": 0}  ← 會輪流呼吸
    #
    #   "anchor": "left"  → x 代表元素的左邊緣（文字靠左對齊排版時用）
    #
    #   動畫（任何元素都可以加）
    #     "float": 4, "float_period": 5      上下漂浮 4px，5 秒一輪
    #     "breathe": 0.02, "breathe_period": 6   放大縮小 2%，6 秒一輪（像呼吸）
    #
    #   按鈕（加上 action 就會變按鈕）
    #     "action": "open_link" 打開網址並關閉 / "alert" 跳到第二層 / "close" 直接關閉
    #     "bg": 底色, "hover_bg": 滑鼠移上去的底色        ← 有填就變成膠囊形按鈕
    #     "border": 外框顏色, "hover_border": ...
    #     "hover_color": 滑鼠移上去的文字顏色
    #     "pad_x": 左右留白, "pad_y": 上下留白
    # ----------------------------------------------------------

    # ======== 第一層 ========
    "layer1": [
        # 版面：葉子在左、文字在右（文字都靠左對齊，左邊緣對齊在 x = 120）
        {"img": "../img/backgroundTracker/bottomPic.png", "width": 1000, "x": -250, "y": 10,
         "breathe": 0.012, "breathe_period": 8,   # 放大縮小 1.2%，8 秒一次（吸 4 秒、吐 4 秒）
         "behind_alert": True},     # 👈 第二層時也留在玻璃後面

        {"text": "{title}", "style": "title",
         "color": PAPER, "align": "left", "anchor": "left",
         "x": 120, "y": -80},

        {"text": "{message}", "style": "body",
         "color": MIST, "align": "left", "anchor": "left", "x": 120, "y": 5},

        {"text": "開始休行", "style": "button",
         "color": INK,
         "bg": MACARON["mint"], "hover_bg": PAPER,
         "anchor": "left", "x": 120, "y": 105,
         "action": "open_link"},

        {"text": "先不要", "style": "button", "color": MIST, "hover_color": INK,
         "border": (246, 244, 239, 110), "hover_bg": MACARON["lavender"], "hover_border": MACARON["lavender"],
         "anchor": "left", "x": 360, "y": 105,
         "action": "alert"},
    ],

    # ======== 第二層（警告）========
    "layer2": [
        # 跟第一層同一欄：左邊緣一樣對齊在 x = 120
        {"text": "{alert_title}", "style": "title",
         "color": PAPER, "align": "left", "anchor": "left",
         "x": 120, "y": -35},

        {"text": "下次一定...", "style": "button", "color": MIST, "hover_color": INK,
         "border": (246, 244, 239, 110), "hover_bg": MACARON["pink"], "hover_border": MACARON["pink"],
         "anchor": "left", "x": 120, "y": 70,
         "action": "close"},
    ],

    "link_url": "https://imaptgl.github.io/stamp/",
}
# ==============================================================

RAW_PATH = "/tmp/mac_bg_raw.png"
BLUR_PATH = "/tmp/mac_bg_blur.png"
GLASS_PATH = "/tmp/mac_bg_glass.png"


# ============================ 系統字體（macOS）============================
def _norm(s):
    return s.lower().replace(" ", "").replace("-", "").replace("_", "")


def find_mac_font(name, size):
    """用名稱找 Mac 上的字體：PostScript 名稱 → 家族＋樣式完全符合 → 關鍵字都符合"""
    from AppKit import NSFont, NSFontManager
    font = NSFont.fontWithName_size_(name, size)
    if font:
        return font
    fm = NSFontManager.sharedFontManager()
    key = _norm(name)
    words = [w for w in name.lower().replace("-", " ").split() if w]
    fuzzy = None
    for family in fm.availableFontFamilies():
        members = fm.availableMembersOfFontFamily_(family) or []
        if _norm(family) == key and members:
            return NSFont.fontWithName_size_(members[0][0], size)
        for m in members:
            if _norm(f"{family}{m[1]}") == key:          # 例：Momochidori + Wide Medium
                return NSFont.fontWithName_size_(m[0], size)
            haystack = _norm(f"{family} {m[1]} {m[0]}")
            if fuzzy is None and all(w in haystack for w in words):
                fuzzy = m[0]
    return NSFont.fontWithName_size_(fuzzy, size) if fuzzy else None


def list_mac_fonts(keyword):
    from AppKit import NSFontManager
    fm = NSFontManager.sharedFontManager()
    key = _norm(keyword)
    found = False
    for family in fm.availableFontFamilies():
        members = fm.availableMembersOfFontFamily_(family) or []
        if key in _norm(family) or any(key in _norm(f"{m[0]} {m[1]}") for m in members):
            found = True
            print(f"\n字體家族：{family}")
            for m in members:
                print(f"   \"{family} {m[1]}\"   或   \"{m[0]}\"")
    if not found:
        print(f"找不到含有「{keyword}」的字體。Adobe Fonts 的字要在 Creative Cloud 按「安裝」。")
    else:
        print("\n👉 把上面任一個引號裡的名稱填進 font")


# ============================ 小工具 ============================
def ease_out_cubic(t):
    t = max(0.0, min(1.0, t))
    return 1 - (1 - t) ** 3


def lerp(a, b, t):
    return a + (b - a) * t


def fill_placeholders(s, values):
    """把 {message} 這類標籤換成實際文字；不認識的標籤保留原樣"""
    return re.sub(r"\{(\w+)\}", lambda m: str(values.get(m.group(1), m.group(0))), s)


def resolve_trigger_view(payload):
    """依照觸發的條件，算出這次彈窗的 layer1 / layer2 / 網址（文字都已經填好）"""
    triggers = CONFIG["triggers"]
    idx = payload.get("index", 0)
    trig = triggers[idx] if 0 <= idx < len(triggers) else {}
    nums = payload.get("vars", {})
    values = dict(nums)
    for k, v in {**CONFIG.get("default_texts", {}), **trig.get("texts", {})}.items():
        values[k] = fill_placeholders(v, nums)

    def fill(items):
        return [{k: fill_placeholders(v, values) if isinstance(v, str) else v for k, v in item.items()}
                for item in items]

    return (fill(trig.get("layer1", CONFIG.get("layer1", []))),
            fill(trig.get("layer2", CONFIG.get("layer2", []))),
            trig.get("link_url", CONFIG["link_url"]))


# ============================ 彈窗畫面 ============================
def run_ui(payload=None):
    os.environ['PYGAME_HIDE_SUPPORT_PROMPT'] = "hide"
    import pygame
    layer1_cfg, layer2_cfg, link_url = resolve_trigger_view(payload or {})

    pygame.init()
    info = pygame.display.Info()
    screen_w, screen_h = info.current_w, info.current_h
    screen = pygame.display.set_mode((screen_w, screen_h), pygame.NOFRAME)
    clock = pygame.time.Clock()
    cx, cy = screen_w // 2, screen_h // 2

    # ---------- 背景 ----------
    if all(os.path.exists(p) for p in (RAW_PATH, BLUR_PATH, GLASS_PATH)):
        raw_bg = pygame.transform.smoothscale(pygame.image.load(RAW_PATH).convert(), (screen_w, screen_h))
        blur_bg = pygame.transform.smoothscale(pygame.image.load(BLUR_PATH).convert(), (screen_w, screen_h))
        glass_bg = pygame.transform.smoothscale(pygame.image.load(GLASS_PATH).convert(), (screen_w, screen_h))
    else:
        print("⚠️ 找不到截圖檔，改用純色背景")
        raw_bg = pygame.Surface((screen_w, screen_h)); raw_bg.fill((0, 0, 0))
        blur_bg = pygame.Surface((screen_w, screen_h)); blur_bg.fill(CONFIG["bg_fallback_color"])
        glass_bg = pygame.Surface((screen_w, screen_h)); glass_bg.fill((10, 10, 15))

    # 把墨色直接疊進模糊背景（之後就不用每幀多畫一層）
    tint = CONFIG.get("bg_tint")
    if tint and tint[3] > 0:
        t_surf = pygame.Surface((screen_w, screen_h), pygame.SRCALPHA)
        t_surf.fill(tint)
        blur_bg.blit(t_surf, (0, 0))
        glass_bg.blit(t_surf, (0, 0))

    # 等視窗真的顯示出來才開始淡入（畫的是原始截圖，使用者看不出來）
    shown_events = {getattr(pygame, n) for n in ("WINDOWSHOWN", "WINDOWFOCUSGAINED", "ACTIVEEVENT") if hasattr(pygame, n)}
    warm_start = pygame.time.get_ticks()
    window_shown = False
    while pygame.time.get_ticks() - warm_start < 1000:
        for event in pygame.event.get():
            if event.type in shown_events:
                window_shown = True
        screen.blit(raw_bg, (0, 0))
        pygame.display.flip()
        clock.tick(60)
        if window_shown and pygame.time.get_ticks() - warm_start > 150:
            break

    # ---------- 暗角 ----------
    vignette = pygame.Surface((screen_w, screen_h), pygame.SRCALPHA)
    max_r = int(math.hypot(cx, cy))
    for r in range(max_r, 0, -6):
        a = int(CONFIG["vignette_strength"] * (1 - r / max_r) ** 1.6)
        pygame.draw.circle(vignette, (0, 0, 0, a), (cx, cy), r)

    # ---------- 噪點（多留一圈邊，才能微微移動）----------
    NOISE_MARGIN = 48
    noise = None
    if CONFIG.get("noise_img") and os.path.exists(CONFIG["noise_img"]):
        noise = pygame.transform.smoothscale(pygame.image.load(CONFIG["noise_img"]).convert_alpha(),
                                             (screen_w + NOISE_MARGIN, screen_h + NOISE_MARGIN))
    noise_offset = [0, 0]

    # ---------- 柔邊圓點（光點、呼吸圓點共用）----------
    soft_cache = {}
    def soft_circle(color, radius):
        key = (tuple(color[:3]), radius)
        if key not in soft_cache:
            size = radius * 4
            s = pygame.Surface((size, size), pygame.SRCALPHA)
            for i in range(radius * 2, 0, -1):          # 由外往內，邊緣柔和
                a = int(255 * min(1.0, (radius * 2 - i) / (radius * 1.1) + 0.05))
                pygame.draw.circle(s, (*color[:3], min(255, a)), (size // 2, size // 2), i)
            soft_cache[key] = s
        return soft_cache[key]

    # ---------- 漂浮光點 ----------
    pcfg = CONFIG.get("particles") or {}
    particles = []
    for _ in range(pcfg.get("count", 0)):
        particles.append({
            "x": random.uniform(0, screen_w), "y": random.uniform(0, screen_h),
            "r": random.randint(*pcfg.get("radius", (2, 6))),
            "v": random.uniform(*pcfg.get("speed", (6, 18))),
            "a": random.randint(*pcfg.get("alpha", (40, 130))),
            "c": random.choice(pcfg.get("colors", [PAPER])),
            "phase": random.uniform(0, math.tau),
            "sway": random.uniform(6, 20),
        })

    def update_draw_particles(target, dt, now, alpha_mul):
        for p in particles:
            p["y"] -= p["v"] * dt
            if p["y"] < -20:
                p["y"] = screen_h + 20
                p["x"] = random.uniform(0, screen_w)
            x = p["x"] + math.sin(now * 0.5 + p["phase"]) * p["sway"]
            twinkle = 0.75 + 0.25 * math.sin(now * 1.3 + p["phase"])
            s = soft_circle(p["c"], p["r"])
            s.set_alpha(int(p["a"] * twinkle * alpha_mul))
            target.blit(s, s.get_rect(center=(int(x), int(p["y"]))))

    # ---------- 文字繪製 ----------
    warned_fonts = set()

    def render_text_mac(item, color, font_name):
        """用 macOS 系統畫字（支援 Adobe Fonts 安裝的字體）；找不到字體回傳 None"""
        import AppKit as AK
        size = item.get("size", 24)
        font = find_mac_font(font_name, size)
        if font is None:
            return None
        # 可變字型：粗細（wght）、寬度（wdth）
        axes = {}
        if item.get("weight") is not None: axes[0x77676874] = float(item["weight"])   # 'wght'
        if item.get("width") is not None:  axes[0x77647468] = float(item["width"])    # 'wdth'
        if axes:
            desc = font.fontDescriptor().fontDescriptorByAddingAttributes_({AK.NSFontVariationAttribute: axes})
            font = AK.NSFont.fontWithDescriptor_size_(desc, size) or font
        para = AK.NSMutableParagraphStyle.alloc().init()
        para.setAlignment_({"left": AK.NSTextAlignmentLeft, "right": AK.NSTextAlignmentRight}
                           .get(item.get("align", "center"), AK.NSTextAlignmentCenter))
        if item.get("leading"):                 # 固定行距（px）
            para.setMinimumLineHeight_(item["leading"])
            para.setMaximumLineHeight_(item["leading"])
        else:
            para.setLineHeightMultiple_(item.get("line_height", 1.2))
        r, g, b = color[:3]
        attrs = {
            AK.NSFontAttributeName: font,
            AK.NSForegroundColorAttributeName: AK.NSColor.colorWithSRGBRed_green_blue_alpha_(r / 255, g / 255, b / 255, 1.0),
            AK.NSKernAttributeName: float(item.get("letter_spacing", 0)),
            AK.NSParagraphStyleAttributeName: para,
        }
        astr = AK.NSMutableAttributedString.alloc().initWithString_attributes_(item["text"], attrs)
        # 每一行最後一個字不要加字距，不然整行會往左偏
        text = item["text"]
        try:
            for i, ch in enumerate(text):
                if i == len(text) - 1 or text[i + 1] == "\n":
                    astr.addAttribute_value_range_(AK.NSKernAttributeName, 0.0, (i, 1))
        except Exception:
            pass
        size = astr.size()
        w, h = int(math.ceil(size.width)) + 2, int(math.ceil(size.height)) + 2
        rep = AK.NSBitmapImageRep.alloc().initWithBitmapDataPlanes_pixelsWide_pixelsHigh_bitsPerSample_samplesPerPixel_hasAlpha_isPlanar_colorSpaceName_bytesPerRow_bitsPerPixel_(
            None, w, h, 8, 4, True, False, AK.NSDeviceRGBColorSpace, 0, 0)
        ctx = AK.NSGraphicsContext.graphicsContextWithBitmapImageRep_(rep)
        AK.NSGraphicsContext.saveGraphicsState()
        AK.NSGraphicsContext.setCurrentContext_(ctx)
        astr.drawInRect_(AK.NSMakeRect(0, 0, w, h))
        ctx.flushGraphics()
        AK.NSGraphicsContext.restoreGraphicsState()
        png_type = getattr(AK, "NSBitmapImageFileTypePNG", None) or getattr(AK, "NSPNGFileType")
        png = rep.representationUsingType_properties_(png_type, {})
        return pygame.image.load(io.BytesIO(bytes(png))).convert_alpha()

    font_cache = {}
    def render_text_pygame(item, color, font_file):
        """用字體檔（.ttf/.otf）畫字"""
        key = (font_file, item.get("size", 24))
        if key not in font_cache:
            font_cache[key] = pygame.font.Font(font_file, key[1])
        font = font_cache[key]
        color = color[:3]
        spacing = int(round(item.get("letter_spacing", 0)))
        line_h = int(item["leading"]) if item.get("leading") else int(font.get_linesize() * item.get("line_height", 1.2))
        lines = []
        for ln in item["text"].split("\n"):
            if spacing == 0 or len(ln) <= 1:
                lines.append(font.render(ln, True, color))
                continue
            chars = [font.render(c, True, color) for c in ln]
            s = pygame.Surface((max(1, sum(c.get_width() for c in chars) + spacing * (len(chars) - 1)), font.get_height()), pygame.SRCALPHA)
            x = 0
            for c in chars:
                s.blit(c, (x, 0)); x += c.get_width() + spacing
            lines.append(s)
        w = max(1, max(s.get_width() for s in lines))
        block = pygame.Surface((w, line_h * (len(lines) - 1) + font.get_height()), pygame.SRCALPHA)
        align = item.get("align", "center")
        for i, s in enumerate(lines):
            x = 0 if align == "left" else (w - s.get_width() if align == "right" else (w - s.get_width()) // 2)
            block.blit(s, (x, i * line_h))
        return block

    def is_font_file(name):
        return str(name).lower().endswith((".ttf", ".otf", ".ttc"))

    def render_text(item, color):
        # 依序嘗試：這段文字指定的字體 → default_font → fallback_font → 蘋方
        chain = [item.get("font"), CONFIG["default_font"], CONFIG.get("fallback_font"), "PingFang TC"]
        for name in [n for n in chain if n]:
            surf = None
            if is_font_file(name):
                if os.path.exists(name):
                    surf = render_text_pygame(item, color, name)
            else:
                try:
                    surf = render_text_mac(item, color, name)
                except Exception as e:
                    print(f"⚠️ 系統字體繪製失敗：{e}")
            if surf:
                return surf
            if name not in warned_fonts:
                warned_fonts.add(name)
                print(f"⚠️ 找不到字體「{name}」，改用下一個備用字體")
        return render_text_pygame(item, color, None)

    # ---------- 膠囊按鈕（3 倍大畫再縮小，邊緣才會圓滑）----------
    def make_pill(w, h, fill, border, border_w=1):
        SS = 3
        big = pygame.Surface((w * SS, h * SS), pygame.SRCALPHA)
        rect = big.get_rect()
        radius = h * SS // 2
        if fill:
            pygame.draw.rect(big, fill, rect, border_radius=radius)
        if border:
            pygame.draw.rect(big, border, rect, width=max(1, int(border_w * SS * 1.2)), border_radius=radius)
        return pygame.transform.smoothscale(big, (w, h))

    def make_button(item):
        txt = render_text(item, item.get("color", PAPER))
        txt_h = render_text(item, item.get("hover_color", item.get("color", PAPER)))
        has_pill = any(item.get(k) for k in ("bg", "border", "hover_bg", "hover_border"))
        px, py = (item.get("pad_x", 28), item.get("pad_y", 10)) if has_pill else (0, 0)
        w, h = txt.get_width() + px * 2, txt.get_height() + py * 2
        if has_pill:
            w = max(w, int(item.get("min_width", 0)))     # 規範：按鈕最小寬度
            if item.get("height"):                          # 規範：按鈕固定高度
                h = max(int(item["height"]), txt.get_height())
        w, h = int(w), int(h)
        normal = pygame.Surface((w, h), pygame.SRCALPHA)
        hover = pygame.Surface((w, h), pygame.SRCALPHA)
        if has_pill:
            normal.blit(make_pill(w, h, item.get("bg"), item.get("border")), (0, 0))
            hover.blit(make_pill(w, h, item.get("hover_bg", item.get("bg")),
                                 item.get("hover_border", item.get("border"))), (0, 0))
        normal.blit(txt, txt.get_rect(center=(w // 2, h // 2)))
        hover.blit(txt_h, txt_h.get_rect(center=(w // 2, h // 2)))
        return normal, hover

    # ---------- 呼吸動畫：先把每一格縮放好 ----------
    # 寬高的變化都維持偶數，中心點才不會半像素半像素地抖動
    BREATHE_STEPS = 48
    def make_breathe_frames(item, base):
        amp = item["breathe"]
        src = pygame.image.load(item["img"]).convert_alpha()
        bw, bh = base.get_size()
        mid = pygame.transform.smoothscale(src, (int(bw * (1 + amp) * 1.1), int(bh * (1 + amp) * 1.1)))
        frames = []
        for i in range(BREATHE_STEPS):
            f = 1 - amp + 2 * amp * i / (BREATHE_STEPS - 1)
            w = bw + 2 * round((bw * f - bw) / 2)
            h = bh + 2 * round((bh * f - bh) / 2)
            frames.append(pygame.transform.smoothscale(mid, (w, h)))
        return frames

    def breath_value(now, period):
        """-1（吐完）～ 1（吸飽），用餘弦曲線，頭尾都會慢下來"""
        return -math.cos(now * math.tau / period)

    # ---------- 字型規範：套樣式＋依螢幕寬度縮放 ----------
    design_w = CONFIG.get("design_width")
    unit = max(screen_w, 1280) / design_w if design_w else 1.0     # 跟網頁的 --u 一樣

    def apply_style(item):
        if "text" not in item:
            return item
        merged = {**CONFIG.get("text_styles", {}).get(item.get("style"), {}), **item}
        for k in ("size", "leading", "min_width", "height", "pad_x", "pad_y"):
            if merged.get(k) is not None:
                merged[k] = merged[k] * unit
        merged["size"] = max(1, int(round(merged.get("size", 24 * unit))))
        if merged.get("tracking") is not None and "letter_spacing" not in item:
            merged["letter_spacing"] = merged["size"] * merged["tracking"] / 1000
        return merged

    # ---------- 準備每一層的元素 ----------
    def build_layer(items):
        built = []
        for item in map(apply_style, items):
            pos = (cx + item.get("x", 0), cy + item.get("y", 0))
            e = {"item": item, "pos": pos, "action": item.get("action"),
                 "behind_alert": item.get("behind_alert", False), "hover_t": 0.0,
                 "index": len(built)}
            if "img" in item:
                if not os.path.exists(item["img"]):
                    print(f"⚠️ 找不到圖片 {item['img']}，略過")
                    continue
                surf = pygame.image.load(item["img"]).convert_alpha()
                if item.get("width", 0) > 0:
                    ow, oh = surf.get_size()
                    surf = pygame.transform.smoothscale(surf, (item["width"], int(item["width"] * oh / ow)))
                e.update(kind="img", surf=surf, hover=surf, scale_cache={})
                if item.get("breathe"):
                    e["breathe_frames"] = make_breathe_frames(item, surf)
                pad = (0, 0)
            elif "dots" in item:
                e.update(kind="dots")
                n, gap, r = len(item["dots"]), item.get("gap", 16), item.get("size", 4)
                e["surf"] = pygame.Surface(((n - 1) * gap + r * 4, r * 4), pygame.SRCALPHA)   # 只拿來算範圍
                pad = (0, 0)
            elif e["action"]:
                normal, hover = make_button(item)
                e.update(kind="button", surf=normal, hover=hover)
                pad = (0, 0) if any(item.get(k) for k in ("bg", "border", "hover_bg")) else (24, 16)
            else:
                e.update(kind="text", surf=render_text(item, item.get("color", PAPER)))
                pad = (0, 0)
            if item.get("anchor") == "left":       # x 指的是左邊緣，不是中心
                pos = (pos[0] + e["surf"].get_width() // 2, pos[1])
                e["pos"] = pos
            e["rect"] = e["surf"].get_rect(center=pos)
            e["hit"] = e["rect"].inflate(*pad)
            built.append(e)
        return built

    layer1 = build_layer(layer1_cfg)
    layer2 = build_layer(layer2_cfg)
    behind_alert = [e for e in layer1 if e["behind_alert"]]

    ui_layer = pygame.Surface((screen_w, screen_h), pygame.SRCALPHA)
    scene_surf = pygame.Surface((screen_w, screen_h)).convert()

    # ---------- 畫單一元素（含所有動畫）----------
    def scaled(e, surf, factor, steps=40):
        """縮放結果快取起來，呼吸動畫才不會每幀重算"""
        if abs(factor - 1) < 0.001:
            return surf
        key = (id(surf), round(factor * steps * 25))
        cache = e.setdefault("scale_cache", {})
        if key not in cache:
            w, h = surf.get_size()
            cache[key] = pygame.transform.smoothscale(surf, (max(1, int(w * factor)), max(1, int(h * factor))))
        return cache[key]

    def draw_element(target, e, now, layer_t, alpha_mul=1.0):
        item = e["item"]
        # 進場
        start = CONFIG["enter_delay"] + e["index"] * CONFIG["enter_stagger"]
        p = ease_out_cubic((layer_t - start) / CONFIG["enter_duration"])
        if p <= 0:
            return
        dy = (1 - p) * CONFIG["enter_rise"]
        # 漂浮
        if item.get("float"):
            dy += math.sin(now * math.tau / item.get("float_period", 5) + e["index"]) * item["float"]
        # 呼吸
        factor = 1.0
        breath_frame = None
        if item.get("breathe") and e.get("breathe_frames"):
            b = breath_value(now, item.get("breathe_period", 8))
            frames = e["breathe_frames"]
            breath_frame = frames[int(round((b + 1) / 2 * (len(frames) - 1)))]
        alpha = int(255 * p * alpha_mul)
        cx_e, cy_e = e["pos"][0], e["pos"][1] + dy

        if e["kind"] == "dots":
            n, gap, r = len(item["dots"]), item.get("gap", 16), item.get("size", 4)
            x0 = cx_e - (n - 1) * gap / 2
            for i, color in enumerate(item["dots"]):
                wave = 0.5 + 0.5 * math.sin(now * 2.2 - i * 0.9)      # 依序呼吸
                s = soft_circle(color, r)
                s2 = scaled(e, s, 0.7 + 0.5 * wave)
                s2.set_alpha(int(alpha * (0.45 + 0.55 * wave)))
                target.blit(s2, s2.get_rect(center=(int(x0 + i * gap), int(cy_e))))
            return

        if e["kind"] == "button":
            h = e["hover_t"]
            if h > 0.01:
                surf = e["surf"].copy()
                e["hover"].set_alpha(int(255 * h))
                surf.blit(e["hover"], (0, 0))
            else:
                surf = e["surf"]
            factor *= 1 + 0.05 * h
            if abs(factor - 1) > 0.001:
                w, hh = surf.get_size()
                surf = pygame.transform.smoothscale(surf, (int(w * factor), int(hh * factor)))
        else:
            if e["action"]:                       # 圖片按鈕：滑鼠移上去放大
                factor *= 1 + 0.05 * e["hover_t"]
            if breath_frame is not None:
                surf = breath_frame
            else:
                surf = scaled(e, e["surf"], factor) if not e["action"] else (
                    pygame.transform.smoothscale(e["surf"], (int(e["surf"].get_width() * factor), int(e["surf"].get_height() * factor)))
                    if abs(factor - 1) > 0.001 else e["surf"])

        surf.set_alpha(alpha)
        target.blit(surf, surf.get_rect(center=(int(cx_e), int(cy_e))))

    # ---------- 畫整個畫面 ----------
    def draw_background(target, blur_alpha, glass_alpha, now, dt, alpha_mul, behind=None):
        target.blit(raw_bg, (0, 0))
        blur_bg.set_alpha(blur_alpha)
        target.blit(blur_bg, (0, 0))
        if noise:
            noise.set_alpha(blur_alpha)
            target.blit(noise, (-noise_offset[0], -noise_offset[1]))
        if behind:
            for e in behind:
                draw_element(target, e, now, 999)   # 999 = 已經進場完成
        if glass_alpha > 0:
            glass_bg.set_alpha(glass_alpha)
            target.blit(glass_bg, (0, 0))
        vignette.set_alpha(blur_alpha)
        target.blit(vignette, (0, 0))
        update_draw_particles(target, dt, now, alpha_mul)

    def draw_intro(target, alpha, now, dt, layer_t):
        draw_background(target, alpha, 0, now, dt, alpha / 255)
        ui_layer.fill((0, 0, 0, 0))
        for e in layer1:
            draw_element(ui_layer, e, now, layer_t)
        ui_layer.set_alpha(alpha)
        target.blit(ui_layer, (0, 0))

    def draw_alert(target, alpha, now, dt, layer_t):
        draw_background(target, 255, int(alpha * CONFIG["glass_opacity"]), now, dt, 1.0, behind_alert)
        ui_layer.fill((0, 0, 0, 0))
        for e in layer2:
            draw_element(ui_layer, e, now, layer_t)
        ui_layer.set_alpha(alpha)
        target.blit(ui_layer, (0, 0))

    def find_hovered(items, pos):
        for i in range(len(items) - 1, -1, -1):
            if items[i]["action"] and items[i]["hit"].collidepoint(pos):
                return i
        return None

    # ---------- 主迴圈 ----------
    state = "fade_in"   # fade_in → intro →（fade_to_alert → alert）→ fade_out
    prev_scene = "intro"
    elapsed = 0         # 這段轉場播了幾毫秒
    now = 0.0           # 動畫用的總時間（秒）
    layer_start = 0.0   # 目前這一層從什麼時候開始（給進場動畫用）
    frame = 0
    action = None
    running = True
    cursor_hand = False

    while running:
        dt_ms = min(clock.tick(60), 1000 / 30)   # 卡頓時動畫不會跳到結尾
        dt = dt_ms / 1000
        elapsed += dt_ms
        now += dt
        frame += 1

        # 噪點每 3 幀換一次位置 → 底片顆粒感
        if noise and CONFIG.get("noise_flicker") and frame % 3 == 0:
            noise_offset[0] = random.randint(0, NOISE_MARGIN)
            noise_offset[1] = random.randint(0, NOISE_MARGIN)

        mouse_pos = pygame.mouse.get_pos()
        current = layer1 if state in ("fade_in", "intro") else layer2
        hovered = find_hovered(current, mouse_pos) if state in ("intro", "alert") else None

        # 滑鼠移上去／移開時平滑過渡
        for layer in (layer1, layer2):
            for i, e in enumerate(layer):
                if e["action"]:
                    target = 1.0 if (layer is current and i == hovered) else 0.0
                    e["hover_t"] += (target - e["hover_t"]) * min(1.0, dt * 12)

        want_hand = hovered is not None
        if want_hand != cursor_hand:
            try:
                pygame.mouse.set_cursor(pygame.SYSTEM_CURSOR_HAND if want_hand else pygame.SYSTEM_CURSOR_ARROW)
            except Exception:
                pass
            cursor_hand = want_hand

        for event in pygame.event.get():
            if state not in ("intro", "alert"):
                continue
            clicked = None
            if event.type == pygame.KEYDOWN and event.key == pygame.K_ESCAPE:
                clicked = "close"
            elif event.type == pygame.MOUSEBUTTONDOWN and event.button == 1:
                if hovered is not None:
                    clicked = current[hovered]["action"]
                elif not any(e["action"] for e in current):
                    clicked = "close"   # 這一層沒有按鈕 → 點哪裡都能關

            if clicked == "alert" and state == "intro":
                state, elapsed, layer_start = "fade_to_alert", 0, now
            elif clicked in ("open_link", "close"):
                action, prev_scene, state, elapsed = clicked, state, "fade_out", 0

        progress = min(1.0, elapsed / CONFIG["fade_ms"])
        if progress >= 1.0:
            if state == "fade_in": state = "intro"
            elif state == "fade_to_alert": state = "alert"
            elif state == "fade_out": running = False

        layer_t = now - layer_start
        eased = ease_out_cubic(progress)
        if state in ("fade_in", "intro"):
            draw_intro(screen, int(eased * 255) if state == "fade_in" else 255, now, dt, layer_t)
        elif state in ("fade_to_alert", "alert"):
            draw_alert(screen, int(eased * 255) if state == "fade_to_alert" else 255, now, dt, layer_t)
        else:  # fade_out：把剛剛那個畫面整個淡掉
            (draw_intro if prev_scene == "intro" else draw_alert)(scene_surf, 255, now, dt, layer_t)
            screen.blit(raw_bg, (0, 0))
            scene_surf.set_alpha(int((1 - eased) * 255))
            screen.blit(scene_surf, (0, 0))

        pygame.display.flip()

    pygame.quit()
    if action == "open_link":
        subprocess.Popen(["open", link_url])
    sys.exit(0)


# ============================ 觸發條件 ============================
def key_matches(key, name):
    from pynput import keyboard
    special = getattr(keyboard.Key, name, None)
    if special is not None:
        return key == special
    return getattr(key, "char", None) is not None and key.char.lower() == name.lower()


def as_list(v):
    return list(v) if isinstance(v, (list, tuple)) else [v]


# Mac 鍵盤上每個實體按鍵的代碼 → 字母（不管現在是注音還是英文輸入法都一樣）
MAC_VK = {0: "a", 1: "s", 2: "d", 3: "f", 4: "h", 5: "g", 6: "z", 7: "x", 8: "c", 9: "v",
          11: "b", 12: "q", 13: "w", 14: "e", 15: "r", 16: "y", 17: "t", 18: "1", 19: "2",
          20: "3", 21: "4", 22: "6", 23: "5", 24: "=", 25: "9", 26: "7", 27: "-", 28: "8",
          29: "0", 30: "]", 31: "o", 32: "u", 33: "[", 34: "i", 35: "p", 37: "l", 38: "j",
          39: "'", 40: "k", 41: ";", 42: "\\", 43: ",", 44: "/", 45: "n", 46: "m", 47: ".", 50: "`"}


def key_name(key):
    """按鍵的名字：字母鍵回傳 "c"，特殊鍵回傳 "enter"、"space" 這類"""
    vk = getattr(key, "vk", None)
    if vk in MAC_VK:
        return MAC_VK[vk]
    ch = getattr(key, "char", None)
    if ch:
        return (chr(ord(ch) + 96) if ord(ch) < 32 else ch).lower()   # Ctrl+C 會變成控制字元
    return getattr(key, "name", str(key))


# ---------- 系統狀態小工具（macOS）----------
def screen_is_on():
    """螢幕亮著、而且沒有鎖定"""
    import Quartz
    if Quartz.CGDisplayIsAsleep(Quartz.CGMainDisplayID()):
        return False
    d = Quartz.CGSessionCopyCurrentDictionary() or {}
    return not d.get("CGSSessionScreenIsLocked")


def idle_seconds():
    """多久沒碰鍵盤滑鼠（秒）"""
    import Quartz
    return Quartz.CGEventSourceSecondsSinceLastEventType(
        Quartz.kCGEventSourceStateHIDSystemState, Quartz.kCGAnyInputEventType)


_battery_cache = {"t": float("-inf"), "value": (None, False)}
def battery_status():
    """回傳（電量 %, 是不是正在用電池）；桌機沒電池回傳 (None, False)。5 秒內重複問就用上次的結果"""
    if time.monotonic() - _battery_cache["t"] < 5:
        return _battery_cache["value"]
    try:
        out = subprocess.run(["pmset", "-g", "batt"], capture_output=True, text=True, timeout=5).stdout
        m = re.search(r"(\d+)%", out)
        value = (int(m.group(1)) if m else None, "Battery Power" in out)
    except Exception:
        value = (None, False)
    _battery_cache.update(t=time.monotonic(), value=value)
    return value


def bluetooth_connected_devices():
    """回傳 {裝置名稱: 種類}，只列出現在連著的藍牙裝置"""
    try:
        out = subprocess.run(["system_profiler", "SPBluetoothDataType", "-json"],
                             capture_output=True, text=True, timeout=15).stdout
        devices = {}
        for ctrl in json.loads(out).get("SPBluetoothDataType", []):
            for entry in ctrl.get("device_connected", []) or []:
                for name, info in entry.items():
                    devices[name] = (info or {}).get("device_minorType", "")
        return devices
    except Exception:
        return {}


def default_audio_output():
    """回傳（Mac 目前的聲音輸出裝置名稱, 是不是藍牙）"""
    try:
        out = subprocess.run(["system_profiler", "SPAudioDataType", "-json"],
                             capture_output=True, text=True, timeout=15).stdout
        for group in json.loads(out).get("SPAudioDataType", []):
            for item in group.get("_items", []) or []:
                if item.get("coreaudio_default_audio_output_device") == "spaudio_yes":
                    return item.get("_name", ""), "bluetooth" in item.get("coreaudio_device_transport", "")
    except Exception:
        pass
    return "", False


_tis = {}
def current_input_source():
    """目前的輸入法 ID，例如 com.apple.inputmethod.TCIM.Zhuyin"""
    import ctypes
    from ctypes import c_void_p, c_char_p, c_long, c_bool, c_uint32
    if not _tis:
        carbon = ctypes.cdll.LoadLibrary("/System/Library/Frameworks/Carbon.framework/Carbon")
        cf = ctypes.cdll.LoadLibrary("/System/Library/Frameworks/CoreFoundation.framework/CoreFoundation")
        carbon.TISCopyCurrentKeyboardInputSource.restype = c_void_p
        carbon.TISGetInputSourceProperty.restype = c_void_p
        carbon.TISGetInputSourceProperty.argtypes = [c_void_p, c_void_p]
        cf.CFStringGetCString.argtypes = [c_void_p, c_char_p, c_long, c_uint32]
        cf.CFStringGetCString.restype = c_bool
        cf.CFRelease.argtypes = [c_void_p]
        _tis.update(carbon=carbon, cf=cf, key=c_void_p.in_dll(carbon, "kTISPropertyInputSourceID"))
    src = _tis["carbon"].TISCopyCurrentKeyboardInputSource()
    if not src:
        return None
    try:
        prop = _tis["carbon"].TISGetInputSourceProperty(src, _tis["key"])
        buf = ctypes.create_string_buffer(256)
        ok = prop and _tis["cf"].CFStringGetCString(prop, buf, 256, 0x08000100)   # UTF-8
        return buf.value.decode() if ok else None
    finally:
        _tis["cf"].CFRelease(src)


# ---------- 每一種條件 ----------
class Trigger:
    """所有條件的共同骨架。需要的事件再覆寫就好"""
    def __init__(self, cfg, fire):
        self.cfg = cfg
        self._fire = fire

    def fire(self):
        """跳出彈窗；如果已經有彈窗開著會回傳 False"""
        return self._fire(self)

    def vars(self):            # 給 {count}、{minutes} 這類標籤用的數字
        return {}

    def on_key(self, key): pass
    def on_key_up(self, key): pass
    def on_click(self, button): pass
    def on_tick(self, now): pass      # 每 0.5 秒呼叫一次
    def reset(self): pass             # 彈窗關掉後呼叫


class CountTrigger(Trigger):
    """數次數：N 次（或 within 秒內 N 次）就觸發"""
    def __init__(self, cfg, fire):
        super().__init__(cfg, fire)
        self.count = cfg.get("count", 10)
        self.within = cfg.get("within")
        self.hits = deque()

    def hit(self):
        t = time.monotonic()
        self.hits.append(t)
        if self.within:
            while self.hits and t - self.hits[0] > self.within:
                self.hits.popleft()
        if len(self.hits) >= self.count:
            self.fire()

    def vars(self):
        return {"count": self.count}

    def reset(self):
        self.hits.clear()


class KeyCountTrigger(CountTrigger):
    """按某個鍵（或某幾個鍵）N 次"""
    def __init__(self, cfg, fire):
        super().__init__(cfg, fire)
        self.keys = as_list(cfg["key"])

    def on_key(self, key):
        if any(key_matches(key, k) for k in self.keys):
            self.hit()


class MouseClickTrigger(CountTrigger):
    """滑鼠左鍵／右鍵點 N 次"""
    def __init__(self, cfg, fire):
        super().__init__(cfg, fire)
        self.buttons = as_list(cfg.get("button", "left"))

    def on_click(self, button):
        if getattr(button, "name", None) in self.buttons:
            self.hit()


class InputSwitchTrigger(CountTrigger):
    """中英切換 N 次"""
    SHIFT_NAMES = ("shift", "shift_r", "shift_l")

    def __init__(self, cfg, fire):
        super().__init__(cfg, fire)
        self.methods = as_list(cfg.get("methods", ["source", "shift_tap"]))
        self.last_source = None
        self.last_hit = float("-inf")
        self.shift_down_at = None
        self.shift_alone = False
        if "source" in self.methods:
            try:
                self.last_source = current_input_source()
            except Exception as e:
                print(f"⚠️ 讀不到目前輸入法，略過 source 偵測：{e}")
                self.methods = [m for m in self.methods if m != "source"]

    def switched(self):
        t = time.monotonic()
        if t - self.last_hit > 0.3:        # 同一次切換被兩種方法同時抓到，只算一次
            self.last_hit = t
            self.hit()

    def on_tick(self, now):
        if "source" not in self.methods:
            return
        src = current_input_source()
        if src and src != self.last_source:
            if self.last_source is not None:
                self.switched()
            self.last_source = src

    def on_key(self, key):
        if "shift_tap" not in self.methods:
            return
        if any(key_matches(key, n) for n in self.SHIFT_NAMES):
            if self.shift_down_at is None:
                self.shift_down_at, self.shift_alone = time.monotonic(), True
        else:
            self.shift_alone = False        # Shift + 其他鍵 = 打大寫，不算切換

    def on_key_up(self, key):
        if "shift_tap" not in self.methods or not any(key_matches(key, n) for n in self.SHIFT_NAMES):
            return
        if self.shift_down_at is not None and self.shift_alone and time.monotonic() - self.shift_down_at < 0.5:
            self.switched()
        self.shift_down_at = None


class ScreenOnTrigger(Trigger):
    """螢幕連續亮著 N 分鐘"""
    def __init__(self, cfg, fire):
        super().__init__(cfg, fire)
        self.minutes = cfg.get("minutes", 50)
        self.break_sec = cfg.get("break_minutes", 5) * 60
        self.start = self.last_tick = time.monotonic()

    def on_tick(self, now):
        slept = now - self.last_tick > 30           # 電腦睡著過（迴圈中斷很久）
        self.last_tick = now
        if slept or not screen_is_on() or idle_seconds() >= self.break_sec:
            self.start = now
        elif now - self.start >= self.minutes * 60:
            self.fire()

    def vars(self):
        return {"minutes": self.minutes}

    def reset(self):
        self.start = time.monotonic()


class ScreenIdleTrigger(Trigger):
    """螢幕亮著，但 N 分鐘沒碰鍵盤滑鼠"""
    def __init__(self, cfg, fire):
        super().__init__(cfg, fire)
        self.minutes = cfg.get("minutes", 10)
        self.done = False

    def on_tick(self, now):
        idle = idle_seconds()
        if idle < self.minutes * 60:
            self.done = False                       # 有人動了 → 下次再沒動就會再跳
        elif not self.done and screen_is_on() and self.fire():
            self.done = True

    def vars(self):
        return {"minutes": self.minutes}


class BatteryTrigger(Trigger):
    """電量降到 below% 以下跳一次；要充回 below% 以上才會再跳"""
    instances = []

    def __init__(self, cfg, fire):
        super().__init__(cfg, fire)
        self.below = cfg.get("below", 50)
        self.only_on_battery = cfg.get("only_on_battery", True)
        self.done = False
        self.level = None
        BatteryTrigger.instances.append(self)

    def on_tick(self, now):
        level, on_battery = battery_status()
        if level is None:
            return
        self.level = level
        if level >= self.below:
            self.done = False
            return
        if self.done or (self.only_on_battery and not on_battery):
            return
        # 同時低於好幾個門檻（例如一開就 40%）→ 只讓最低的那個跳，其他的當作跳過了
        lower = [b for b in BatteryTrigger.instances
                 if b is not self and not b.done and b.below < self.below and level < b.below]
        if lower:
            return
        if self.fire():
            for b in BatteryTrigger.instances:
                if b.below >= self.below and level < b.below:
                    b.done = True

    def vars(self):
        return {"battery": self.level if self.level is not None else "?"}


class ShortcutTrigger(CountTrigger):
    """按住 Cmd / Ctrl 再按其他鍵 N 次"""
    MOD_NAMES = {"cmd": ("cmd", "cmd_r", "cmd_l"), "ctrl": ("ctrl", "ctrl_r", "ctrl_l")}
    OTHER_MODS = ("shift", "shift_r", "alt", "alt_r", "caps_lock")

    def __init__(self, cfg, fire):
        super().__init__(cfg, fire)
        self.mods = set(as_list(cfg.get("modifiers", ["cmd", "ctrl"])))
        self.keys = [str(k).lower() for k in as_list(cfg.get("keys", []))]
        self.held = set()

    def mod_of(self, key):
        for mod, names in self.MOD_NAMES.items():
            if any(key_matches(key, n) for n in names):
                return mod
        return None

    def on_key(self, key):
        mod = self.mod_of(key)
        if mod:
            self.held.add(mod)
            return
        if not (self.held & self.mods) or any(key_matches(key, n) for n in self.OTHER_MODS):
            return
        if self.keys and key_name(key) not in self.keys:
            return
        self.hit()

    def on_key_up(self, key):
        mod = self.mod_of(key)
        if mod:
            self.held.discard(mod)


class LateNightTrigger(Trigger):
    """start ~ end 之間還在用電腦，每 every_minutes 分鐘跳一次"""
    def __init__(self, cfg, fire):
        super().__init__(cfg, fire)
        self.start = self.hhmm(cfg.get("start", "01:00"))
        self.end = self.hhmm(cfg.get("end", "06:00"))
        self.every = max(1, int(cfg.get("every_minutes", 30)))
        self.active_sec = cfg.get("active_minutes", 2) * 60
        self.done = set()
        self.time_str = ""

    @staticmethod
    def hhmm(s):
        h, m = str(s).split(":")
        return int(h) * 60 + int(m)

    def on_tick(self, now):
        t = datetime.datetime.now()
        since = (t.hour * 60 + t.minute - self.start) % 1440      # 從 start 開始過了幾分鐘
        length = (self.end - self.start) % 1440 or 1440
        if since >= length:
            return
        night = (t - datetime.timedelta(minutes=since)).date()     # 跨過午夜也算同一晚
        slot = (night, since // self.every)
        if slot in self.done or not screen_is_on() or idle_seconds() > self.active_sec:
            return
        self.time_str = f"{t.hour}:{t.minute:02d}"
        if self.fire():
            self.done.add(slot)

    def vars(self):
        return {"time": self.time_str}


class BluetoothTrigger(Trigger):
    """藍牙耳機連上（或戴上）的那一刻"""
    def __init__(self, cfg, fire):
        super().__init__(cfg, fire)
        self.minor_types = [t.lower() for t in cfg.get("minor_types", ["Headphones", "Headset"])]
        self.names = [n.lower() for n in cfg.get("names", [])]
        self.require_in_ear = cfg.get("require_in_ear", True)
        self.every = cfg.get("check_every", 3)
        self.next_check = 0
        self.device = ""
        self.known = set() if cfg.get("fire_if_already_connected") else self.matching()

    def matching(self):
        found = set()
        for name, kind in bluetooth_connected_devices().items():
            if self.names:
                if any(n in name.lower() for n in self.names):
                    found.add(name)
            elif kind.lower() in self.minor_types:
                found.add(name)
        if self.require_in_ear and found:
            out_name, is_bt = default_audio_output()
            if not is_bt:
                return set()                                # 聲音沒從耳機出來 = 沒戴著
            found = {d for d in found if d == out_name or d in out_name or out_name in d}
        return found

    def on_tick(self, now):
        if now < self.next_check:
            return
        self.next_check = now + self.every
        current = self.matching()
        new = current - self.known
        if new:
            self.device = sorted(new)[0]
            if self.fire():
                self.known = current
                return
        self.known &= current                       # 拔掉的從名單移除，下次連上才會再跳

    def vars(self):
        return {"device": self.device}


# 💡 以後要加新條件：繼承 Trigger 寫一個 class，覆寫需要的 on_key / on_click / on_tick，
#    再登記在下面，CONFIG["triggers"] 就能用那個 type。
TRIGGER_TYPES = {
    "key_count": KeyCountTrigger,
    "mouse_click": MouseClickTrigger,
    "input_switch": InputSwitchTrigger,
    "screen_on": ScreenOnTrigger,
    "screen_idle": ScreenIdleTrigger,
    "battery": BatteryTrigger,
    "bluetooth": BluetoothTrigger,
    "shortcut": ShortcutTrigger,
    "late_night": LateNightTrigger,
}


# ---------- 截圖＋顯示彈窗 ----------
def prepare_background():
    from PIL import Image, ImageFilter, ImageEnhance
    for p in (RAW_PATH, BLUR_PATH, GLASS_PATH):
        if os.path.exists(p): os.remove(p)
    subprocess.run(["screencapture", "-x", RAW_PATH])
    if os.path.exists(RAW_PATH):
        try:
            img = Image.open(RAW_PATH).convert("RGB")
            scale = 0.5 if img.width > 2000 else 1.0   # Retina 先縮小再模糊，比較快
            if scale != 1.0:
                img = img.resize((int(img.width * scale), int(img.height * scale)), Image.LANCZOS)
            r = CONFIG["blur_radius"] * scale
            img.filter(ImageFilter.GaussianBlur(r)).save(BLUR_PATH)
            glass = img.filter(ImageFilter.GaussianBlur(r * 2))
            ImageEnhance.Brightness(glass).enhance(CONFIG["glass_brightness"]).save(GLASS_PATH)
        except Exception as e:
            print(f"⚠️ 背景模糊處理失敗：{e}")


def show_popup(index, values):
    prepare_background()
    payload = json.dumps({"index": index, "vars": values}, ensure_ascii=False)
    subprocess.run([sys.executable, os.path.abspath(sys.argv[0]), "ui", payload])


def run_preview(arg):
    triggers = CONFIG["triggers"]
    if arg is None or not arg.isdigit() or not (1 <= int(arg) <= len(triggers)):
        print("\n要預覽哪一個？輸入：python3 backgroundTrackerLegacy.py preview 編號\n")
        for i, t in enumerate(triggers, 1):
            print(f"  {i:>2}. {t.get('name', t['type'])}")
        return
    i = int(arg) - 1
    t = triggers[i]
    sample = {"count": t.get("count", "?"), "minutes": t.get("minutes", "?"),
              "battery": t.get("below", 50) - 1, "device": "AirPods",
              "time": t.get("start", "1:30").lstrip("0") or "0:00"}
    show_popup(i, sample)


def run_earbuds_check():
    """每 2 秒印一次：連著哪些耳機、聲音從哪裡出來、算不算戴著"""
    cfg = next((t for t in CONFIG["triggers"] if t["type"] == "bluetooth"), {"type": "bluetooth"})
    checker = BluetoothTrigger(cfg, lambda t: True)
    print("戴上、拿下耳機試試看（Ctrl+C 結束）\n")
    try:
        while True:
            devices = bluetooth_connected_devices()
            out_name, is_bt = default_audio_output()
            worn = checker.matching()
            print(f"連著：{devices or '（沒有）'}｜聲音輸出：{out_name}{'（藍牙）' if is_bt else ''}"
                  f"｜{'✅ 算戴著：' + '、'.join(worn) if worn else '❌ 不算戴著'}")
            time.sleep(2)
    except KeyboardInterrupt:
        pass


def run_tracker():
    from pynput import keyboard, mouse
    from Foundation import NSRunLoop, NSDate

    popup_open = threading.Event()
    triggers = []

    def fire(trigger):
        if popup_open.is_set():
            return False
        popup_open.set()
        index = CONFIG["triggers"].index(trigger.cfg)
        print(f"🔔 觸發：{trigger.cfg.get('name', trigger.cfg['type'])}")

        def worker():
            try:
                show_popup(index, trigger.vars())
            finally:
                for t in triggers: t.reset()
                popup_open.clear()
        threading.Thread(target=worker, daemon=True).start()
        return True

    for cfg in CONFIG["triggers"]:
        cls = TRIGGER_TYPES.get(cfg["type"])
        if cls is None:
            print(f"⚠️ 不認識的觸發條件：{cfg['type']}，略過")
            continue
        try:
            triggers.append(cls(cfg, fire))
        except Exception as e:
            print(f"⚠️ 條件「{cfg.get('name', cfg['type'])}」啟動失敗，略過：{e}")

    def dispatch(method, *args):
        # 放開按鍵一定要傳下去，不然彈窗期間放開的 Cmd/Ctrl 會被當成一直按著
        if popup_open.is_set() and method != "on_key_up":
            return
        for t in triggers:
            try:
                getattr(t, method)(*args)
            except Exception as e:
                print(f"⚠️ {t.cfg.get('name', t.cfg['type'])} 出錯：{e}")

    keyboard.Listener(on_press=lambda k: dispatch("on_key", k),
                      on_release=lambda k: dispatch("on_key_up", k)).start()
    mouse.Listener(on_click=lambda x, y, b, pressed: pressed and dispatch("on_click", b)).start()

    print("\n【背景偵測已啟動】請隨意使用電腦...（Ctrl+C 結束）")
    for t in triggers:
        print(f"   ✓ {t.cfg.get('name', t.cfg['type'])}")

    # 主執行緒跑 macOS 的事件迴圈（輸入法變化要靠它才收得到），順便每 0.5 秒檢查時間類條件
    try:
        while True:
            NSRunLoop.currentRunLoop().runUntilDate_(NSDate.dateWithTimeIntervalSinceNow_(0.5))
            time.sleep(0.05)
            dispatch("on_tick", time.monotonic())
    except KeyboardInterrupt:
        print("\n掰掰 👋")


if __name__ == "__main__":
    # 從此檔案所在目錄解析相對路徑。
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    cmd = sys.argv[1] if len(sys.argv) > 1 else None
    arg = sys.argv[2] if len(sys.argv) > 2 else None
    if cmd == "ui":
        run_ui(json.loads(arg) if arg else None)
    elif cmd == "preview":
        run_preview(arg)
    elif cmd == "earbuds":
        run_earbuds_check()
    elif cmd == "fonts":
        list_mac_fonts(arg or "")
    else:
        run_tracker()
