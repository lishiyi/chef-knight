# 🍳 地牢大厨（Chef Knight）

[![CI Checks](https://github.com/lishiyi/chef-knight/actions/workflows/ci.yml/badge.svg)](https://github.com/lishiyi/chef-knight/actions/workflows/ci.yml)
[![Deploy GitHub Pages](https://github.com/lishiyi/chef-knight/actions/workflows/deploy-pages.yml/badge.svg)](https://lishiyi.github.io/chef-knight/)

一款纯前端手绘奇幻风 **2D 动作肉鸽地牢 + 厨房烹饪模拟经营 + 炉灶技能树增量成长** Web / PWA 游戏。

- 🎮 **在线游玩（GitHub Pages）**：https://lishiyi.github.io/chef-knight/
- 📱 **全平台支持**：桌面键鼠 / 纯鼠 / 纯键 / 升级版游戏手柄（双马达震动、UI 空间导航与动态按键提示）+ 移动端横屏双摇杆与自动瞄准 + 离线可安装 PWA

---

## ✨ 游戏特色（v2.0.0）

- **8 大主题生态地牢（32 层 · 多房间探索）**：菌菇前厅、海鲜下水道、多汁丛林、糖果洞窟、炙热熔炉、极寒冰窖、琥珀蜜酒窖、星辉御膳殿；各配专属机关陷阱、小房间随机奇遇与第 4 层生态头领 Boss。
- **6 把可切换厨具兵器**：铁铸锅铲、秘银斩骨重刀、炙焰铁串枪、双持疾风打蛋器、铸铁旋风大炒锅、星辉御膳天勺——拥有独立攻击弧度、攻速与专属被动机制。
- **44 节点四向炉灶技能树 + 4 大招牌技能**：连锁闪电、弹墙擀面杖、抛物线炸肉排重锤、环绕旋转锅铲，覆盖 Ch1 基础 / Ch2 大师 / Ch3 星辉三阶段成长。
- **厨房模拟经营闭环**：32 道手绘怪物料理、香料加倍调味、哥布林帮厨与侍者自动化、VIP 皇家哥布林、4 日巡访美食评论家、32 件奇珍展示柜与套装加成。
- **局内肉鸽构筑与沉浸视听**：层间三选一灶火祝福 + 6 组双祝福灶火羁绊 + 黄金精英怪 + 6 种地牢奇物 + 11 首无缝 8 小节原创 BGM（厨房 + 8 生态 + Boss 专属 + 终盘冲刺，支持平滑交叉淡入淡出）。
- **双槽滚动存档与离线 PWA**：主/备双槽滚动存档备份与带校验和的导入导出；3 层 Service Worker 缓存 + `version.json` 单文件 SHA-256 增量热同步，代码更新零重复下载未变更素材。

---

## 🛠️ 技术栈与架构

- **框架**：React 19 + TypeScript (Strict) + Vite 6 + Tailwind CSS v4 + HTML5 Canvas 2D + Web Audio API
- **严格分层**：
  - `src/data/` — 100% 数据驱动配置（生态、怪物、Boss、武器、食材、菜谱、技能树、祝福、奇珍、音频与分级资源清单）
  - `src/game/core/` — 纯 TS 模拟内核（`GameEngine`、`KitchenController`、`DungeonSessionController`、`SnapshotBuilder`、`GameEngineDebugAdapter`、`SaveManager`、`SoundManager`、`GamepadProfile.ts`、`SpatialHash`）
  - `src/game/systems/` — 战斗与数值系统（`CombatSystem`、`TrapSystem`、`BossPatternSystem`、`SignatureSkillSystem`、`EnemyAISystem`、`combatFormulas`、`CookingSystem`、`MovementSystem`、`ProgressionSystem`、`SpawnSystem`）
  - `src/game/render/` — 模块化 Canvas 2D 渲染管线（`CanvasRenderer`、`KitchenRenderer`、`EntityRenderer` + `src/game/render/entities/*`、`WeaponVfxRenderer`、`BossTelegraphRenderer`、`DungeonTrapsRenderer`、`gradientCache`、`AssetManager` 分级按需预加载）
  - `src/ui/` — 解耦 React UI 层（`HUD` 拆分为 `KitchenHUD` / `DungeonHUD` / `BossHealthBar` / `PauseOverlay` / `AchievementToast` / `UtilityControls`、`ModalHost.tsx` 懒加载弹窗托管与 `src/ui/skillTree/*` 模块化技能树）
  - `src/debug/` — 开发/调试工具（生产环境默认隐藏且完全按需分包，仅在开发模式或 URL 携带 `?debug=1` 时启用）

---

## 🚀 本地开发与测试

需要 **Node.js 22+**。

```bash
# 安装依赖
npm ci

# 启动开发服务器（http://localhost:5173）
npm run dev

# 静态检查（Biome Lint + Format）
npm run lint

# TypeScript 类型检查
npm run typecheck

# 运行 Vitest 单元测试与数值平衡回归
npm run test

# 构建生产包（生成含 SHA-256 清单的 dist/version.json）
npm run build

# 运行 Playwright 无头浏览器 E2E 测试（含移动端横屏与 PWA 缓存验证）
VITE_BASE_PATH=/chef-knight/ npm run build
VITE_BASE_PATH=/chef-knight/ npx playwright test
```

> 提示：在生产预览或线上环境需要打开调试面板时，可在 URL 后附加 `?debug=1` 后按 `F2` 或 `` ` ``。

---

## 📄 开源协议

本项目基于 [MIT License](./LICENSE) 开源。
