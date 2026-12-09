# VinylGroove 产品开发汇总文档

---

## 一、产品概述与核心愿景

- **产品定位**：将实体黑胶唱片的独特仪式感与探索乐趣带入数字音乐世界。
- **品牌名称**：**VinylGroove**。
- **核心理念**：*Collect records you love, discover new sounds, and build your own music universe, one record at a time.*
- **设计规范**：
  - **色彩**：Burnt Sienna（`#6B3A2A`、`#A0522D`、`#CD7F32`、`#E8C07A`），搭配胡桃木与黄铜质感。
  - **字体**：标题 **Space Mono**，正文 **Rubik**。
  - **质感**：黑胶光泽、转盘旋转动效、封套 3D 翻转。

---

## 二、技术架构

| 层级 | 方案 | 说明 |
| :--- | :--- | :--- |
| 前端框架 | React 19 + TanStack Start v1 | 支持 SSR 与服务端函数 |
| 路由 | TanStack Router（文件式路由） | URL 参数同步探索状态 |
| 样式 | Tailwind CSS v4 + shadcn/Radix UI | 设计变量主题化 |
| 本地存储 | LocalStorage | 收藏数据保存在设备上，暂无账号系统 |
| 音频引擎 1 | Web Audio API | 黑胶底噪 + 基于种子的演示旋律 |
| 音频引擎 2 | Spotify Web Playback SDK | PKCE 授权，需 Premium |
| 元数据 | Discogs API | 发行信息、曲目、封套 |
| 地图 | Natural Earth SVG，26 组区域地图 | 按需加载大洲/国家/城市 |

---

## 三、功能模块

### 1. 🌟 探索（Exploration）—— 最重要的功能
- **世界地图 → 大洲 → 国家 → 城市 → 唱片店列表**，层层下钻，城市使用真实坐标标注。
- **按流派分箱**：Jazz、Soul & Funk、Rock、Electronic、Hip-Hop、Folk、Ambient、World、City Pop、Classical 共 10 类。
- **翻箱体验**：模拟在店里逐张翻唱片，店铺收藏事先未知。
- **东京示范店 DragonGroove**：收录 19 张真实专辑（Miles Davis、Billie Eilish、Frank Ocean、Nujabes、方大同、Takao Uematsu 等），配真实封面与曲目；A/B 面按时长虚拟划分。

### 2. 唱机播放（Play）
- 可拖拽唱臂选曲/跳轨，播放时唱臂向内缓慢移动。
- A/B 面翻面。
- 封套展示正面封面，可翻转查看背面曲目表。

### 3. 我的收藏（Collection）
- 创建、重命名、删除唱片箱；箱面显示第一张唱片封面。
- 在店里看到喜欢的唱片可直接放入指定箱子，并可一键放上唱机。

### 4. 外部音乐源
- **Spotify（`/spotify`）**：已连接成功；可搜索专辑（每次最多 10 条）并在唱机上播放，播放器名称 “VinylGroove Turntable”。
  - 注意：需 Spotify Premium；登录需在独立浏览器标签打开；本地运行需使用 `http://127.0.0.1:端口/spotify` 作为回调地址（Spotify 已禁止 localhost）。
- **Discogs**：已安全连接并验证可读取真实唱片数据。

---

## 四、页面结构

```text
/                     首页
/collection           我的收藏
/play                 唱机播放
/explore              地图探索
/explore/store/:id    唱片店内部（流派分箱）
/spotify              Spotify 连接与播放
```

---

## 五、开发历程摘要

1. 确定愿景、配色与字体，搭建三大功能（收藏 / 唱机 / 探索）的演示版本。
2. 讨论音源方案，确定 **Discogs 提供资料 + Spotify 提供音频**。
3. 接入 Spotify 并解决问题：嵌入预览中被拒、回调地址不匹配、搜索 “Invalid limit”、本地 localhost 不被允许。
4. 项目更名为 **VinylGroove**（保留原有收藏与 Spotify 连接）。
5. 升级真实地图（大洲/国家/城市），建成东京 DragonGroove 示范店。
6. 接入 Discogs 并验证读取成功。
7. **2026-12-08：完成 Spotify 跨页共享播放会话改造，作为播放稳定性的关键开发里程碑。** 详细记录如下。

### 关键里程碑：Spotify 跨页播放设备失效修复（2026-12-08，日本时间）

**突破点：将 Spotify 播放设备的生命周期从单个页面提升到同一浏览器标签内的共享会话，让 Play 和 Spotify 两个入口接管同一台播放设备。**

#### 问题与关键证据

用户反馈：在 Play 中选择 **Spotify** 可以听到原曲，但切换到独立 `/spotify` 页面，搜索专辑并尝试播放时出现设备激活错误。这个补充确认了 Play 的成功播放使用的是真实 Spotify 音源。

| 证据 | 观察结果 | 排查意义 |
| :--- | :--- | :--- |
| 浏览器环境 | Chromium、安全上下文、DRM `available` | 报告未显示受保护媒体能力缺失 |
| SDK 就绪 | `lastEvent: ready`、`readyReceived: true` | SDK 曾报告设备准备就绪 |
| 当前设备 | `currentDeviceListed: false` | 播放时，SDK 提供的设备 ID 已不在 Spotify 返回的设备列表中 |
| 激活失败 | `reason: not-listed`、`transferAccepted: false`、HTTP `404` | 失败发生在播放设备注册/激活阶段 |
| 已有恢复措施 | 激活检查 8 次、自动重连 1 次后仍失败 | 单纯增加等待和重试没有解决本次用户反馈的问题 |

设备列表中存在一个名为 VinylGroove 的设备，不能证明它就是当前页面持有的设备；连接检测继续按确切设备 ID 核对，导出的报告不包含 ID、设备名称或 Token。

代码检查发现，原实现中 Play 与 Spotify 页面各自创建 SDK 播放器，离开页面便暂停并断开，进入另一页又重新注册。Token 回调也绑定在原页面生命周期上。跨页时反复注销/注册，以及旧页异步指令与新页播放的交接，是需要修复的生命周期隐患。**诊断报告本身仍不足以证明 Spotify 服务端丢失设备的全部原因。**

#### 实施的修正

- 新增共享会话模块 [`src/lib/spotify-session.ts`](src/lib/spotify-session.ts)，由 Play 和 Spotify 页面复用同一个 SDK 播放器与已就绪设备 ID，避免普通跨页操作重复注册设备。
- 离开页面立即暂停；下一页等待暂停完成再接管，等待上限为 **3 秒**。暂停无响应时丢弃旧设备，防止迟到的暂停指令干扰新播放。
- 每个页面单独订阅事件，退出时移除自己的监听；Token 获取与刷新由共享会话持有，不随原页面卸载而停止。
- 无页面使用时保留已暂停设备 **30 秒**，方便切换页面或音源，随后释放。手动重连、退出 Spotify 或再次获取会话时检测到应用/授权变化，会使旧会话失效。
- 保留播放前的设备核对、有限激活重试及一次自动恢复；不使用同名设备替代当前设备。模拟音频与 Spotify 切换时先停止原音源。

页面接入位于 [`SpotifyTurntable.tsx`](src/components/SpotifyTurntable.tsx)。跨页会话与页面回归测试分别位于 [`spotify-session.test.ts`](src/test/spotify-session.test.ts) 和 [`spotify-turntable.test.tsx`](src/test/spotify-turntable.test.tsx)。

#### 验证结果与验收边界

修复完成时的工作区验证结果：

| 验证 | 结果 |
| :--- | :--- |
| 自动化测试 | 20 个测试文件、233 项测试通过 |
| TypeScript、相关文件 ESLint、生产构建、差异格式检查 | 通过 |
| 浏览器操作检查 | 25 项通过；Spotify API 与 SDK 使用模拟，模拟音频使用真实 Web Audio 并检查输出信号 |
| 核心跨页回归 | Play Spotify 播放 → Spotify 搜索并播放 → 返回 Play 播放，确认复用同一个 SDK 设备 |
| 恢复与清理 | 暂停交接、Token 回调、设备失效恢复、空闲释放、退出及音源切换均有覆盖 |

本地浏览器验收报告：[`playback-acceptance.json`](.codex-previews/playback-acceptance.json)。这些结果验证了代码行为和模拟场景；用户已确认的真实有声播放发生在修复前的 Play Spotify 入口，**修复后的真实账号跨页播放仍待用户复验，不能记录为已完成真实服务验收。**

复验路径：在同一标签中刷新应用 → Play 选择 Spotify 并播放原曲 → 切到 Spotify 搜索其他专辑并播放 → 返回 Play 再播放；检查是否有声音、是否出现 404，以及切换时是否停止上一段音频。随后再验证断线恢复和长时间播放。

---

## 六、待办事项

- [ ] 用 Discogs 实时数据填充东京唱片店的各流派箱。
- [ ] 显示真实封套与原版曲目表。
- [ ] 保存的 Discogs 唱片再次打开时能正确恢复。
- [ ] 验证 探索 → 唱片 → 收藏 的完整流程。
- [x] 将 Spotify 播放整合进主唱机页面，并实现 Play / Spotify 跨页共享播放会话。
- [ ] 使用真实 Spotify 账号复验修复后的跨页播放、断线恢复及长时间稳定性。
- [ ] 账号系统与云端同步收藏（未来）。
