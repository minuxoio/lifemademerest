目前用到的圖：
- branch01.png、branch02.png：從路邊伸出來的樹枝（統一畫成從左邊伸過來，右邊的會自動翻轉）
- leaf01～leaf04.png：樹叢、樹冠、樹枝上的葉子，也會從空中飄下來
- birdSit.png、birdFly01.png、birdFly02.png：停在樹冠上的鳥、飛過的鳥、結尾停在石頭上的鳥
- monkeyBuddha.png：結尾瀑布下的佛猴
- lilypad.png：結尾池塘裡的睡蓮葉（從專案 img/common/lilyPad.svg 轉出來的）

還在用程式畫的暫代：
- 玩家猴子的背影（之後畫好後放進來，寫在 js/upperBodyTwist.js 最上面 ART.monkeyBack）
  建議：透明背景 PNG，胸部以上的背影，左右置中，身體貼齊圖片下緣
- 花、花瓣、樹叢、石頭、瀑布
tunnel.svg：走路時的森林隧道背景（1920×1080）
waterfall.svg：結尾的瀑布岩壁背景（1920×1080，下方留給程式畫的池塘）

（12/4 更新）
- branchDark.png：伸出來的樹枝，從 tunnel.svg 的 path-43 取出來的那根深色樹枝（取代原本的 branch01/02）
- tunnel.jpg：tunnel.svg 先輸出好的 2560×1440 圖，遊戲讀這張（svg 30MB 太重）。改了 svg 要重新輸出 jpg
- turn/：猴子轉身的過渡畫面，由 back.svg、backTurnLeft.svg、backTurnRight.svg 自動產生
  換了猴子的圖後，在專案根目錄執行：python3 js/makeTurnFrames.py
- 結尾不再畫池塘和睡蓮葉（lilypad.png 目前沒用到）

（12/4 第二版：森林會往前走）
- forest/backdrop.jpg：tunnel.svg 把 Layer_4（所有樹＋那根深色樹枝）隱藏後輸出的背景，2880×1620。
  背景會隨進度往出口推近，出口從遠而近慢慢變大。
- forest/treeL1.png、treeL2.png、treeR1.png：從 tunnel.svg 取出來的樹，一棵棵從出口兩側往前走過來
- branchDark.png：樹枝長在這些樹上，跟著樹一起過來，尖端掃過猴子肩膀
- 地上的樹影、陽光斑點、出口灑下來的光都是程式畫的；速度、樹距、霧色等都在 js/upperBodyTwist.js 的 FW 裡調
- tunnel.jpg 現在沒用到了（保留當參考）

（12/4 第三版：同一個 3D 空間）
- forest/sky.jpg：只有深色底和上方葉子（tunnel.svg 只留 rect-1 和 Layer_2）
- forest/exit.png：出口洞口（tunnel.svg 的 path-3 光、path-44 上方樹叢、polygon-4 開口、polygon-5 山）
  出口放在很遠的地方，跟著進度越走越近；小徑是程式畫的，從腳下一路通到出口
- forest/backdrop.jpg 現在沒用到了
- 人體偵測放在 js/upperBodyTwistWorker.js（背景執行緒）；直接用檔案開啟時會自動退回舊的方式

（12/8 更新：新的側轉猴子）
- backSideSrc.svg：Illustrator 畫的側轉猴子原圖（臉朝畫面左邊）。要改側轉的樣子就改這張
- backTurnLeft.svg（原圖方向）、backTurnRight.svg（左右翻）由它自動產生，套上 back.svg 的質感，不要直接改
- 換圖後在專案根目錄依序執行：
    python3 js/makeSideSvgs.py
    python3 js/makeTurnFrames.py
