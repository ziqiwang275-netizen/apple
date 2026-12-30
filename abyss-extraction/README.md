# 《深渊秘境：暗黑史诗》Cocos Creator 3.8.8 工程

**唯一维护工程为本目录，唯一试玩入口为 [Creator Web Mobile](http://127.0.0.1:8931/)。** 基线为 v0.9.5-alpha.1。12 章及全部学院、战斗、结算界面在这里开发。主场景为 [Main.scene](assets/scenes/Main.scene)。仓库根部的 preview 仅作历史设计与行为参考，不再运行或维护。试玩使用本机 Creator 存档，电脑队友为本地 AI。

## Windows 换机自检

按[仓库交接](../ART_HANDOFF.md)核对 `origin`、`art/visual-overhaul` 与本次交接提交。原目录有未提交改动或本地分叉时先原样保留，另选空目录克隆该分支，不覆盖已有工作。不要同步本地缓存或修改系统 Git 配置。打开编辑器前，在仓库根目录用 PowerShell 运行以下只读检查。

```powershell
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path 'abyss-extraction').Path
$version = (Get-Content -Raw -Encoding UTF8 "$root/package.json" | ConvertFrom-Json).creator.version
if ($version -ne '3.8.8') { throw "Creator $version" }
$scene = (Get-Content -Raw -Encoding UTF8 "$root/assets/scenes/Main.scene.meta" | ConvertFrom-Json).uuid
$start = (Get-Content -Raw -Encoding UTF8 "$root/settings/v2/packages/builder.json" | ConvertFrom-Json).common.startScene
if (!$scene -or $scene -ne $start) { throw 'Check Main.scene UUID' }
$metas = Get-ChildItem "$root/assets" -Recurse -File -Filter '*.meta'
$ids = @{}
foreach ($m in $metas) {
    $id = (Get-Content -Raw -Encoding UTF8 -LiteralPath $m.FullName | ConvertFrom-Json).uuid
    if (!$id -or $ids.ContainsKey($id) -or !(Test-Path -LiteralPath ($m.FullName -replace '\.meta$',''))) { throw $m.FullName }
    $ids[$id] = $true
}
foreach ($n in 2..12) {
    foreach ($kind in 'realm','masonry','fauna') {
        $file = "$root/assets/resources/sprites/${kind}_$n.png"
        if (!(Test-Path -LiteralPath $file) -or !(Test-Path -LiteralPath "$file.meta")) { throw $file }
    }
}
$checks = Import-Csv -Encoding UTF8 'docs/creator-acceptance.csv'
if ($checks.Count -ne 51) { throw 'Check acceptance CSV' }
"Creator $version / Main.scene OK / $($ids.Count) unique UUIDs / 33 chapter textures / 51 checks"
```

本次交接有 158 个唯一的顶层导入 UUID，33 张分章运行贴图。清单有 51 条记录，包含待验项。缺少文件时先检查分支与提交，避免在错误版本上重新生成标识。工程无额外 npm 依赖，使用已安装的 Creator 3.8.8。Mac 的浏览器进度和本地端口不会随 Git 迁移。使用独立浏览器配置验收，保护家里的既有进度。

## 从仓库根目录恢复预览

1. 用 **Cocos Creator 3.8.8** 打开仓库中的 `abyss-extraction/`，等待导入。保留 `package.json`、`tsconfig.json`、`settings/`、`assets/` 及其中已有的 `.meta`。本地缓存、构建目录和存档无需迁移。
2. 打开 `assets/scenes/Main.scene`，确认 Canvas 挂有 [GameApp](assets/scripts/GameApp.ts)。快速查看可用编辑器浏览器预览。要复现验收包，在「项目 → 构建发布」选择 **Web Mobile**，勾选 `Main.scene`，设为初始场景并构建。请显式指定 Web Mobile 和输出目录，历史配置的输出名可能为 wechatgame。Creator 入口无需 Web 专用参数。
3. 以生成的 `index.html` 所在目录为服务根。若输出到工程的 `build/web-mobile/` 且已有 Python 3，确认 8931 未运行已有试玩场次后，在仓库根执行下行命令，再用独立访客会话打开 [Creator 本机预览](http://127.0.0.1:8931/)。Windows 可用 `py -3` 替换 `python3`。

```bash
python3 -B -m http.server 8931 --bind 127.0.0.1 --directory abyss-extraction/build/web-mobile
```

8931 提供已构建的文件。修改脚本或切换 Git 分支后，已打开的游戏仍运行原来的代码。更新前请核对服务目录，保留上个构建，在独立目录重新构建并用隔离存档验收。更新后对比 8931 返回的 `assets/main/index.js` 与验收包的 SHA-256，在新会话复验。进行中的场次留到结算后再刷新。

从学院开始探索，左侧方向键移动和下穿，右侧翻滚、二段跳和交互。键盘用 A/D 移动、W 跳跃、S 下穿、空格翻滚、E 交互、B 背包、R 旋转选中或拖动中的物品、M 地图、Esc 暂停或关闭当前菜单。暂停页可切换音效。首章引导开启时，按提示寻找黄金圣匣，首次拾取树心后检查抉择。浏览器触控模拟结果见[开发日志](../GAME_DEVLOG.md)，手机真机待验。

## 贴图与导入

[AcademyArt.ts](assets/scripts/ui/AcademyArt.ts) 使用 resources/sprites 下的原始图集、拱窗和远山，以及 resources/fonts 下的本地字体。字体授权文件与字体一同保留。运行时只读取工程资源。保留 assets 下现有原件与 .meta，勿重新生成 UUID。改版用独立目录构建，核对 Main.scene、资源、常规和窄屏实拍及隔离存档操作后再替换本机试玩包，不刷新在玩页面。

## 早期 MVP 核心系统（历史摘要）

以下保留最初 8 章的记录，当前 12 章配置见 [GameConfig.ts](assets/scripts/config/GameConfig.ts)。首章保底以首次拾取为界，未拾取可重试，拾取后放弃不会再次补发。

- **魔法学院局外大本营 (`assets/scripts/ui/AcademyUI.ts`)**：
  - 8 大暗黑史诗章节线性闯关（精灵森林 → 魔法学院 → 矮人矿坑 → 海妖神殿 → 恶魔城 → 亡灵墓园 → 龙族遗迹 → 旧神王座），支持普通/噩梦难度与单人/双人增益模式入口。
  - **圣物熔炉（1–5 阶大红永久神铸）**：带出的大红可永久神铸对应魔器（账号永久保留、永不掉落），支持 50 钻石无损剥离。
  - **圣物鉴定室 / 黑市 / 炼金工坊 / 荣誉展馆 / 安全魔匣扩容 / 破产奖学金**。
- **局内竖屏搜打撤 + 武器三选一引擎 (`assets/scripts/battle/BattleController.ts`)**：
  - 8 把魔幻武器自动索敌、分支升级、暗黑超武进化与红色神话词条；搜打撤专属【贪婪三选一】词条（虚空行囊、秘宝雷达、贪婪契约、神偷撤离、暗影敛息）。
  - 游荡强敌【堕落猎人】、守关 Boss、宝箱与魔力祭坛、紫/金/红光柱掉落、战争迷雾与火把照明、传送阵倒计时撤离与逃生卷轴。
- **大红双选引导教程与网格背包 (`assets/scripts/battle/GridBag.ts` & `BattleOverlays.ts`)**：
  - 首局前方金箱必爆大红，自动触发子弹时间暂停 + **【局内融合 vs 带出神铸】双选教程弹窗**。
  - 完整 2D 网格背包 + 安全魔匣（阵亡永不掉落）+ 防误触【局内融合（当场觉醒/禁忌超载）】。

## 主要目录
```text
abyss-extraction/
├── package.json
├── tsconfig.json
├── settings/v2/packages/         # 设计分辨率与启动场景
└── assets/
    ├── scenes/Main.scene         # 启动场景（已挂载 GameApp）
    ├── resources/                # sprites/ 与 textures/，保留贴图和 .meta
    └── scripts/
        ├── GameApp.ts            # 全局入口与场景流转
        ├── config/GameConfig.ts  # 章节、武器、掉落与成长配置
        ├── core/SpriteLoader.ts  # 运行时精灵帧加载
        ├── core/SaveManager.ts   # 本地持久化存档、神铸、鉴定、经济系统
        ├── ui/UIHelper.ts        # 程序化暗黑 UI 构建工具
        ├── ui/AcademyUI.ts       # 魔法学院大厅、圣物熔炉、鉴定室、炼金设施
        └── battle/
            ├── TerrainLayout.ts  # 地形布局
            ├── TerrainRenderer.ts # 地形贴图与裁片
            ├── GridBag.ts        # 2D 网格背包与安全魔匣算法
            ├── BattleOverlays.ts # 三选一、大红双选教程、背包、结算弹窗
            └── BattleController.ts # 局内搜打撤战斗、迷雾、Boss、撤离引擎
```

## 构建范围

`settings/v2/packages/builder.json` 保留了 `wechatgame` 输出名。本批验证的是 Web Mobile 调试包，微信与抖音小游戏导出、发布均未验收。
