# 《深渊秘境：暗黑史诗》Cocos Creator 3.8.8 工程

当前为 `v0.9.5-alpha.1` 首章第一批，使用 TypeScript、720×1280 竖屏设计分辨率及仓库内贴图。Creator 从 [Main.scene](assets/scenes/Main.scene) 运行。独立 Web 首章使用 `preview/index.html?ui=ch01`，见[美术交接](../ART_HANDOFF.md)。两端学院与战斗画面仍有差异。

## 从仓库根目录恢复预览

1. 用 **Cocos Creator 3.8.8** 打开仓库中的 `abyss-extraction/`，等待导入。保留 `package.json`、`tsconfig.json`、`settings/`、`assets/` 及其中已有的 `.meta`。本地缓存、构建目录和存档无需迁移。
2. 打开 `assets/scenes/Main.scene`，确认 Canvas 挂有 [GameApp](assets/scripts/GameApp.ts)。快速查看可用编辑器浏览器预览。要复现验收包，在「项目 → 构建发布」选择 **Web Mobile**，勾选 `Main.scene`，设为初始场景并构建。Creator 入口无需 Web 专用参数。
3. 以生成的 `index.html` 所在目录为服务根。若输出到工程的 `build/web-mobile/` 且已有 Python 3，在仓库根执行下行命令，再用独立访客会话打开 [Creator 本机预览](http://127.0.0.1:8921/)。Windows 可用 `py -3` 替换 `python3`。

```bash
python3 -B -m http.server 8921 --bind 127.0.0.1 --directory abyss-extraction/build/web-mobile
```

从学院开始探索，左侧方向键移动和下穿，右侧翻滚、二段跳和交互。键盘用 A/D 移动、W 跳跃、S 下穿、空格翻滚、E 交互、B 背包、M 地图。首章引导开启时，按提示寻找黄金圣匣，首次拾取树心后检查抉择。浏览器触控模拟结果见[开发日志](../GAME_DEVLOG.md)，手机真机待验。

## 贴图与导入

[SpriteLoader.ts](assets/scripts/core/SpriteLoader.ts) 读取 `assets/resources/` 下的 32 张精灵图和 `textures/lobby_bg.jpg`。[TerrainRenderer.ts](assets/scripts/battle/TerrainRenderer.ts) 从同一资源根的 `sprites/` 加载 `forest_scene.png`、`forest_terrain.png` 和 `ruin_stone.png`。保留 36 张原图及同名带扩展名的 `.meta`，例如 `forest_scene.png.meta`。缺图时先核对大小写和 `/spriteFrame` 子资源，勿用 `assets/textures/` 里的旧副本替代。

本次干净副本导入时，Creator 为 5 份脚本自动生成了 `.ts.meta`，包括两份地形脚本。场景与入口组件已有的 `Main.scene.meta`、`GameApp.ts.meta` 应随源码保留，避免断开引用。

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
