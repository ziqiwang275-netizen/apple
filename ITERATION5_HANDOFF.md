# 《深渊秘境：暗黑史诗》迭代 5 上下文交接文档

> **生成时间**：2026-12-23
> **前序会话**：`f1ab97a2-7dc2-4da2-af5f-3210ee26a483`（迭代 4）
> **工作区**：`d:\work\apple`
> **本地预览**：`http://localhost:8899/`

---

## 新窗口第一步

1. 先读这三份文档：
   - `d:\work\apple\ITERATION5_HANDOFF.md`（本文档：工作方式和接手要点）
   - `d:\work\apple\GAME_DEVLOG.md`（**开发日志**：项目快照、红线规范、完整迭代历史、待办路线图）
   - `d:\work\apple\ITERATION4_HANDOFF.md`（目录结构和代码架构说明，迭代 1–3 细节）
2. 需要查世界观或数值表时，再读 `d:\work\apple\深渊秘境_暗黑史诗_策划案.md`。
3. 用简明中文回复"已接手"，然后等待用户指令。

---

## 用户的长期要求

- **持续更新开发日志**：每完成一个功能或迭代，必须更新 `GAME_DEVLOG.md`：
  1. 在「四、开发日志」最上方追加一条（版本号 + 日期 + 做了什么 + 改动文件 + 验证结果）；
  2. 刷新「一、项目快照」与「二、系统模块完成度看板」（当前迭代、代码行数、验证结果、已知遗留）；
  3. 更新「六、待办路线图」里对应条目的状态（⏳ / 🚧 / ✅ / ❌）；
  4. 修改顶部的「当前版本」与「最后更新」日期。
- 回复用简明中文，引用文件时给 `file:///` 可点击链接。

---

## 当前进度

- **迭代 4 已全部完成**：
  - 全面数值重平衡
  - 功能 #1：重复大红 3 合 1 熔炼 → 创世核心
  - 功能 #3：8 种章节变种怪 + Boss P2 狂暴、护盾、晕眩 + Boss 血条
- **迭代 5 尚未开始**。用户已拿到 14 项建议（见 `GAME_DEVLOG.md` 第六节），还没有拍板。推荐先做 **#1 打击手感**。
- **已知遗留**：熔炼弹窗"已拥有 1/3 大红"状态只做了代码审查，未在实机流程中走到，下次实机测试时顺便补上。

---

## 关键代码位置

| 模块 | Web 预览 | Cocos 3.8 |
|---|---|---|
| 数值、章节、武器、变种怪配置 | `preview/index.html`（内联） | `assets/scripts/config/GameConfig.ts` |
| 存档、强化、神铸、熔炼 | 同上 | `assets/scripts/core/SaveManager.ts` |
| 地图生成 | 同上 | `assets/scripts/battle/DeadCellsBiomeGenerator.ts` |
| 战斗、刷怪、Boss、HUD | 同上 | `assets/scripts/battle/BattleController.ts` |
| 三选一、教程、暂停、结算 | 同上 | `assets/scripts/battle/BattleOverlays.ts` |
| 背包、保险箱 | 同上 | `assets/scripts/battle/GridBag.ts` |
| 学院大厅、熔炉、熔炼弹窗 | 同上 | `assets/scripts/ui/AcademyUI.ts` |
| 融合演出 | 同上 | `assets/scripts/ui/EpicFusionCinematic.ts` |

Cocos 路径都以 `d:\work\apple\abyss-extraction\` 开头。`preview/index.html` 约 4,963 行，**改之前先读准确的行范围**。

---

## 工作经验和坑

1. **启动预览服务**：
   `powershell -ExecutionPolicy Bypass -File d:\work\apple\preview\serve.ps1`
   要以后台守护进程运行（`IsDaemon: true`），并且要 `BypassSandbox: true`，否则用户浏览器和浏览器子代理访问不到。端口已被占用时会报 `HttpListenerException`，说明服务已经在运行。环境重启后服务会停，需要重新启动。
2. **没有全局 `node`**：模拟和校验都写成 `.ps1` 文件执行。不要用内联 `-Command` 写含 `$` 的脚本（容易解析报错）；布尔组合要写成 `((...) -and (...))`。
3. **刷怪上限**：不能只用全图 `enemies.length` 限制刷怪（上限低于初始巡逻怪数量时，刷怪会直接失效）。要同时判断 `activeNearCount < nearCap` 和 `enemies.length < maxMob`。
4. **双端常见偏差**：Boss 血量公式、默认解锁标记、UI 文案倍率最容易两端不一致。改完后跑一次一致性校验脚本：
   `C:\Users\22326\.gemini\antigravity\brain\f1ab97a2-7dc2-4da2-af5f-3210ee26a483\scratch\verify_parity.ps1`
   （同目录还有 `verify_f1_f3.ps1`、`audit_balance.ps1`、`simulate_new_balance.ps1`，可以参考或复制到新会话的 scratch 目录再改）。
5. **实机验证**：用浏览器子代理打开 `http://localhost:8899/` 试玩，验收标准是控制台 0 报错。
6. **迭代 4 平衡报告**：`C:\Users\22326\.gemini\antigravity\brain\f1ab97a2-7dc2-4da2-af5f-3210ee26a483\balance_report_iter4.md`（完整数值表）。
