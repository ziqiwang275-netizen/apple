# 《深渊秘境：暗黑史诗》Cocos Creator 3.8 MVP 工程

竖屏（720×1280）单手暗黑魔幻肉鸽搜打撤小游戏工程，基于 **Cocos Creator 3.8.x + TypeScript** 构建，采用零外部美术依赖的程序化暗黑 UI 与 2.5D 矢量绘制，开箱即可运行验证核心玩法，后续可直接平滑替换为正式美术贴图与 Spine 动画。

## 快速运行步骤
1. 打开 **Cocos Dashboard**，点击【打开】并选择目录：`d:\work\apple\abyss-extraction`。
2. 使用 **Cocos Creator 3.8.x** 打开工程，等待资源自动导入完成。
3. 打开场景 `assets/scenes/Main.scene`（工程已默认配置该场景为启动场景，Canvas 上已挂载 `GameApp`）。
4. 点击编辑器顶部 **▶ 运行（浏览器预览）** 即可直接试玩：
   - 移动端 / 模拟器：单手按住屏幕任意区域滑动移动。
   - PC 浏览器预览：支持 **WASD / 方向键** 移动，按 **B** 键快速打开网格背包。

## 已实现的 MVP 核心系统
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

## 目录结构
```text
d:\work\apple\abyss-extraction
├── package.json
├── tsconfig.json
├── settings/v2/packages/         # 720x1280 竖屏分辨率与微信小游戏构建预设
└── assets/
    ├── scenes/Main.scene         # 启动场景（已挂载 GameApp）
    └── scripts/
        ├── GameApp.ts            # 全局入口与场景流转
        ├── config/GameConfig.ts  # 8章节/8武器/大红/贪婪词条/神铸数值表
        ├── core/SaveManager.ts   # 本地持久化存档、神铸、鉴定、经济系统
        ├── ui/UIHelper.ts        # 程序化暗黑 UI 构建工具
        ├── ui/AcademyUI.ts       # 魔法学院大厅、圣物熔炉、鉴定室、炼金设施
        └── battle/
            ├── GridBag.ts        # 2D 网格背包与安全魔匣算法
            ├── BattleOverlays.ts # 三选一、大红双选教程、背包、结算弹窗
            └── BattleController.ts # 局内搜打撤战斗、迷雾、Boss、撤离引擎
```

## 发布微信 / 抖音小游戏说明
工程已在 `settings/v2/packages/builder.json` 预设 `wechatgame` 输出。在 Cocos Creator 菜单栏点击 **项目 → 构建发布**，选择【微信小游戏】或【字节跳动小游戏（抖音）】即可直接打包导出。
