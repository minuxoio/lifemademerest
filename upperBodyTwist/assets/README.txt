目前用到的圖：
- branch_01.png、branch_02.png：從路邊伸出來的樹枝（統一畫成從左邊伸過來，右邊的會自動翻轉）
- leaf_01～4.png：樹叢、樹冠、樹枝上的葉子，也會從空中飄下來
- birdSit.png、birdFly_01/_02.png：停在樹冠上的鳥、飛過的鳥、結尾停在石頭上的鳥
- monkeyBuddha.png：結尾瀑布下的佛猴
- lilypad.png：結尾池塘裡的睡蓮葉（從專案 assets/睡蓮葉.svg 轉出來的）

還在用程式畫的暫代：
- 玩家猴子的背影（之後畫好後放進來，寫在 script.js 最上面 ART.monkeyBack）
  建議：透明背景 PNG，胸部以上的背影，左右置中，身體貼齊圖片下緣
- 花、花瓣、樹叢、石頭、瀑布
tunnel.svg：走路時的森林隧道背景（1920×1080）
waterfall.svg：結尾的瀑布岩壁背景（1920×1080，下方留給程式畫的池塘）

（12/4 更新）
- branch_dark.png：伸出來的樹枝，從 tunnel.svg 的 path-43 取出來的那根深色樹枝（取代原本的 branch_01/02）
- tunnel.jpg：tunnel.svg 先輸出好的 2560×1440 圖，遊戲讀這張（svg 30MB 太重）。改了 svg 要重新輸出 jpg
- turn/：猴子轉身的過渡畫面，由 back.svg、backTurnLeft.svg、backTurnRight.svg 自動產生
  換了猴子的圖後，在 upperBodyTwist 資料夾執行：python3 tools/make_turn_frames.py
- 結尾不再畫池塘和睡蓮葉（lilypad.png 目前沒用到）

（12/4 第二版：森林會往前走）
- forest/backdrop.jpg：tunnel.svg 把 Layer_4（所有樹＋那根深色樹枝）隱藏後輸出的背景，2880×1620。
  背景會隨進度往出口推近，出口從遠而近慢慢變大。
- forest/tree_L1.png、tree_L2.png、tree_R1.png：從 tunnel.svg 取出來的樹，一棵棵從出口兩側往前走過來
- branch_dark.png：樹枝長在這些樹上，跟著樹一起過來，尖端掃過猴子肩膀
- 地上的樹影、陽光斑點、出口灑下來的光都是程式畫的；速度、樹距、霧色等都在 script.js 的 FW 裡調
- tunnel.jpg 現在沒用到了（保留當參考）

（12/4 第三版：同一個 3D 空間）
- forest/sky.jpg：只有深色底和上方葉子（tunnel.svg 只留 rect-1 和 Layer_2）
- forest/exit.png：出口洞口（tunnel.svg 的 path-3 光、path-44 上方樹叢、polygon-4 開口、polygon-5 山）
  出口放在很遠的地方，跟著進度越走越近；小徑是程式畫的，從腳下一路通到出口
- forest/backdrop.jpg 現在沒用到了
- 人體偵測放在 detect-worker.js（背景執行緒）；直接用檔案開啟時會自動退回舊的方式

（12/8 更新：新的側轉猴子）
- backSide_src.svg：Illustrator 畫的側轉猴子原圖（臉朝畫面左邊）。要改側轉的樣子就改這張
- backTurnLeft.svg（原圖方向）、backTurnRight.svg（左右翻）由它自動產生，套上 back.svg 的質感，不要直接改
- 換圖後在 upperBodyTwist 資料夾依序執行：
    python3 tools/make_side_svgs.py
    python3 tools/make_turn_frames.py

（12/10 更新：新的隧道，一段段往前放大）
- tunnel2/layer.webp：樹叢版隧道，中間挖了柔邊拱形洞（後面那段從洞裡透出來）
- tunnel2/vines.webp：藤蔓、樹枝（透明底），每段隨機出現、左右翻
- tunnel2/end.webp：原圖，最後走進去的那段
- 三張都是 tools/make_tunnel_layers.py 從 Illustrator 的三張 svg 算出來的，換圖後在 upperBodyTwist 執行：
  python3 tools/make_tunnel_layers.py 原圖.svg 樹叢.svg 藤蔓.svg
- 原圖裡隧道盡頭的黑洞、小徑兩旁的黑色地面是透明的，工具會自動補上深色地面
- 速度、藤蔓多寡等在 script.js 的 TUN2 裡調；TUN2.on = false 就改回上一版的森林（forest/ 那些圖）
- tunnelTest.html：單獨看隧道效果的測試頁（可以拖進度、調段數）

（12/10 第二版）
- 要閃的不再是樹枝，是從上面垂下來的藤蔓：tunnel2/vine_long.png（make_tunnel_layers.py 從藤蔓圖切出來的）
- 隧道每段有深有淺、越遠霧越濃；不再疊裝飾用的藤蔓（vines.webp 現在只拿來切 vine_long.png）
- 盡頭（原圖）跟著進度慢慢靠近，最後一串藤蔓過去時已經快到了；走出去要 5.5 秒（script.js 的 ARRIVE）
- 鳥拿掉了
- waterfall2.webp：新的瀑布場景（tools/svg_to_webp.py 從 Illustrator 的 svg 算出來），佛猴坐在中間那顆石頭上
  waterfall.svg 現在沒用到了
