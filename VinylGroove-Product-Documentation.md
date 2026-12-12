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
- **东京示范店 DragonGroove**：收录 20 张真实专辑，张国荣《大熱》（2000）已原位替换 Rock 行末的《風繼續吹》，包含真实封面、环球厂牌和完整 12 首曲目。2026-12-12 经管理员认证更新后，已核对实际 Supabase 公开目录为 20 张，旧专辑不再可读取，其余 19 张及店铺资料保持不变；资料卡沿用现有设计。操作、来源与验证记录见 [DragonGroove 目录](docs/dragon-groove-catalog.md)。A/B 面继续按时长虚拟划分。

### 2. 唱机播放（Play）
- 可拖拽唱臂选曲/跳轨，播放时唱臂向内缓慢移动。
- A/B 面翻面。
- 封套展示正面封面，可翻转查看背面曲目表。

#### Spotify 专辑的虚拟 A/B 分面

以下说明于 **2026-12-10（日本时间）** 核对当前实现。核心规则是：**保持专辑曲序，按播放时长尽量平衡两面，只在完整歌曲之间划分。** 这是 App 的虚拟分面，不表示某个实体黑胶版本的原始面序，也不会切割歌曲音频。

**分面步骤：**

1. `getSpotifyAlbum()` 读取该 Spotify 专辑的完整曲目列表，包括后续分页；排除 `is_playable === false` 或 `duration_ms <= 0` 的曲目。
2. 按 Spotify 返回的顺序，累加可播放歌曲的 `duration_ms`，得到总时长 `T`，以 `T / 2` 作为 A 面的理想时长。
3. `splitAlbumSides()` 遍历第 1 首之后至倒数第 1 首之后的所有分界，比较 `abs(A面累计时长 - T / 2)`，选择差值最小的位置。
4. 分界前的连续曲目放入 A 面，其余连续曲目放入 B 面。不会重排歌曲，也不会为了平均时长截断歌曲。
5. 两个分界同样接近理想时长时，保留较早的分界；当前代码只在差值严格变小时更新结果。

**示意：** 五首歌依次为 7、4、3、3、3 分钟，总长 20 分钟，理想每面 10 分钟。候选 A 面时长为 7、11、14、17 分钟，其中 11 分钟最接近 10 分钟，因此分为：

| 分面 | 曲目 | 总时长 |
| :--- | :--- | :--- |
| A 面 | 第 1～2 首 | 11 分钟 |
| B 面 | 第 3～5 首 | 9 分钟 |

**边界情况与限制：**

- 只有一首可播放歌曲时，全部放在 A 面，B 面为空，翻面按钮不可用。分面函数对空列表返回空 A/B 面；实际载入流程会拒绝没有可播放曲目的专辑。
- 至少两首歌时，A/B 两面都至少有一首歌；歌曲数量不要求相同，也不保证时长完全相等。
- 分面基于当前账号可播放的歌曲。地区不可播曲目被排除后，分界可能与另一账号看到的结果不同。
- 当前不读取实体黑胶的面序，也不按 `disc_number` 分碟。多碟、Deluxe 或 Expanded 专辑中的全部可播放曲目仍合并划成 A/B 两面，尚不支持 A/B/C/D 等多面结构。
- 没有模拟实体黑胶每面可容纳的最大分钟数；很长的专辑仍只分成两面。

**播放与翻面：**

- 播放队列只提交当前面从选中歌曲开始的剩余曲目，关闭随机播放和循环播放，保持曲序。
- 当前面播放结束，或检测到 Spotify 自动播放了该面队列以外的歌曲时，播放器会暂停，不自动跨面播放。
- 点击翻面会先暂停、切换 A/B 面并将唱臂复位；用户需要再次落针开始播放。拖动唱臂的位置按当前面的累计时长换算为具体歌曲及歌内进度。

实现位置：[`spotify-record.ts`](src/lib/spotify-record.ts) 中的 `getSpotifyAlbum()`、`splitAlbumSides()`、`trackAtPosition()`，以及 [`SpotifyRecordPlayer.tsx`](src/components/SpotifyRecordPlayer.tsx) 的播放队列、面末暂停与翻面处理。已有回归用例位于 [`spotify-record.test.ts`](src/test/spotify-record.test.ts) 和 [`spotify-player.test.tsx`](src/test/spotify-player.test.tsx)。

### 3. 我的收藏（Collection）
- 创建、重命名、删除唱片箱；箱面显示第一张唱片封面。
- 在店里看到喜欢的唱片可直接放入指定箱子，并可一键放上唱机。

### 4. 外部音乐源
- **Spotify（`/spotify`）**：连接、搜索专辑（每次最多 10 条），并展示来自 Collection 的最多 5 张推荐封面。选择具体版本后进入 Play 播放，播放器名称 “VinylGroove Turntable”。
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
/spotify              Spotify 连接、搜索与推荐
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
8. **2026-12-09：统一播放入口。** Spotify 页面负责连接、搜索与推荐，所有 Spotify 唱机播放集中到 Play。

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

### 播放入口统一（2026-12-09，日本时间）

- `/spotify` 不创建 SDK 播放器。选择搜索结果后，保存该版本的公开专辑资料，进入 `/play?record=spotify.<albumId>&source=spotify`；不按标题重新匹配版本。
- Play 使用原有唱机、设备恢复、A/B 面、选曲、封套翻转和 Collect。进入页面后按 **Drop needle** 开始播放；模拟音源仍保留，并继续作为普通唱片的默认音源。
- 选择专辑仅缓存资料，不自动加入 Collection；按 **Next** 右侧的 **Collect** 后才加入唱片箱。
- 模拟音源也提供 **Prev → Drop needle / Lift needle → Next → Collect**（2026-12-10）。Prev / Next 只切换当前面的曲目；Lift needle 保留进度，Drop needle 继续播放，当前面结束后再按则从头播放。翻面后等待重新放针。两种音源共用收藏弹窗，可加入现有唱片箱或建立新箱，并保留原唱片 ID。
- 当前标签的搜索词、结果与翻页位置保存在 sessionStorage；从 Play 返回 Spotify 时直接恢复。专辑资料缓存仍保存在 localStorage，刷新 Play 后可恢复具体版本。
- 共享播放会话保留：离开 Play 后暂停，30 秒内返回可复用原设备。Spotify 搜索页面本身不接管设备。

本次全量测试 **274 项通过**；浏览器操作检查 **26 项通过**，覆盖搜索跳转、刷新恢复、返回搜索、设备复用、选曲/拖动唱臂、封套翻转、收藏、音源切换及 320/390px 版面。验收报告见 [`spotify-unified-playback-acceptance.json`](.codex-previews/spotify-unified-playback-acceptance.json)。Spotify 检查使用模拟 API 与 SDK，模拟音源检查使用真实 Web Audio 输出。真实 Spotify 账号声音及长时间稳定性仍需复验，步骤见 [`docs/spotify-testing.md`](docs/spotify-testing.md)。

### Spotify 连接前的 Premium 选择

- 移除连接卡中的 **Premium Account Needed** 文案；点击 **Connect Spotify** 后，显示英文 **Do you have Spotify Premium?** 对话框。
- **Yes, connect Spotify** 继续原有授权流程，保留当前唱片和回跳地址；**No, try simulated audio** 在 Play 中切换同一唱片的模拟音源，独立 Spotify 页面则沿用 Explore 试用入口。
- 关闭对话框不会开始授权，并恢复连接按钮的键盘焦点。客户端 ID 校验、环境检查、重复提交保护和失败重试保留。该选择不代替 Spotify 对实际账号资格的校验。

本次全量测试 **292 项通过**；专用浏览器检查 **13 项通过**，覆盖 Yes/No 分支、关闭恢复、320/390px 版面、原唱片与授权回跳地址的保留。模拟音源验证了真实 Web Audio 输出；Spotify 授权导航使用拦截验证参数，未登录真实账号。验收报告见 [`spotify-premium-question-acceptance.json`](.codex-previews/spotify-premium-question-acceptance.json)。

### Spotify 访客播放权限申请

- 专辑载入或专辑搜索返回 HTTP 403 时，弹出与网站风格一致的英文 **Request Spotify access** 提示，以标题、三步说明和独立联系卡分层展示 Premium、访客准入和确认流程。
- **Email developer** 仅展开 **Gmail**、**Outlook** 网页版选项，移除 **Use mail app**；网页寄信不依赖默认桌面邮件程序，未登录时需先登录相应邮箱。预填收件人 `fj.shu@outlook.com`、主题 **VinylGroove Spotify Access Request**，正文只要求填写 Spotify 绑定 Email，不要求姓名；不会自动发送邮件或自动加入白名单。
- 第一步文案为 **Send your Spotify Email to the Developer.**；第三步为 **Refresh this Page after receiving confirmation.**，提示收到确认后刷新页面。
- **Copy request** 复制收件人、主题和正文，并显示反馈。剪贴板不可用或被拒绝时，显示已选中的文本框供手动复制。
- **Close** 保留当前唱片、搜索结果和 Spotify 登录。HTTP 401/404/429 等错误继续使用原有处理；已取消的旧请求不会弹出申请提示。

本次全量测试 **289 项通过**；新版弹窗浏览器检查 **32 项通过**，覆盖分步排版、320/390px 版面、寄信选项、草稿参数、复制反馈、手动复制回退和关闭后的状态保留。实际点击 Gmail、Outlook 链接，确认可打开对应的网页登录流程；未登录账号或发送邮件。Spotify API、SDK 和剪贴板使用模拟，未访问系统剪贴板。验收报告见 [`spotify-email-options-acceptance.json`](.codex-previews/spotify-email-options-acceptance.json)。此前 HTTP 状态、保存版本及权限恢复重试的浏览器检查保留在 [`spotify-access-dialog-acceptance.json`](.codex-previews/spotify-access-dialog-acceptance.json)。

### 首页唱片桌与 Dragon Groove 滚动展示（2026-12-10，日本时间）

首页按照确认的唱片桌概念图分为导航、主视觉、On the shelf 三块，以两条细分割线区隔。保留深棕、奶油白、铜橙配色；主标题为 **Your next record is waiting.**，简介为 **Explore shops. Collect albums. Drop the needle.**。唯一主按钮 **Start digging** 进入 Explore，旧功能介绍卡和首页底部标语移除。正文、按钮和导航均为真实网页元素；主视觉使用独立压缩图片 [`home-turntable.jpg`](src/assets/home-turntable.jpg)，由 imagegen 按批准的场景制作，提示词保存在 [hero-production-prompt.json](.codex-previews/homepage-concepts/hero-production-prompt.json)。首页主视觉与展示栏版式单独作用于首页；字体和导航由下述视觉更新统一。

On the shelf 通过现有公开目录接口读取 `tokyo~dragongroove` 商店，每次进入首页在客户端挂载后随机抽取最多 **10 张不同 ID 的真实唱片**。同次浏览及专辑资料更新时保留选中批次，少于 10 张时展示实际数量；商店不可用、已归档或没有唱片时不制造替代唱片。目录加载与主视觉独立，失败可在展示栏中重试。

封面单行缓慢向左滚动，以相同内容衔接循环；屏幕阅读器和键盘只访问一组唱片。鼠标悬停、键盘聚焦、触摸操作、打开详情以及标签页隐藏时暂停，另提供手动暂停/继续按钮。手机支持原生横向滑动；系统启用减少动态效果时改为单组静态横滑。最终封面尺寸约为桌面 108px、手机 96px，与下述首页 90% 比例调整保持一致。点击封面沿用专辑详情卡，可收藏并进入默认模拟音源的 Play 页面，保留原唱片 ID。

实现位于 [`HomepageShelf.tsx`](src/components/HomepageShelf.tsx)、[`RecordShelf.tsx`](src/components/RecordShelf.tsx) 和 [`homepage-shelf.ts`](src/lib/homepage-shelf.ts)，回归用例位于 [`homepage-shelf.test.tsx`](src/test/homepage-shelf.test.tsx)。

本次全量测试 **325 项通过**，TypeScript、相关文件 ESLint、生产构建与差异格式检查通过；浏览器操作检查 **28 项通过**，使用实际本地公开目录响应与隔离的浏览器收藏数据，覆盖循环衔接、暂停、320/390/768/1280px 排版、手机原生横滑、减少动态效果及详情→收藏/Play。模拟音源检查使用真实 Web Audio 输出；未登录真实 Spotify 账号。验收报告见 [`homepage-acceptance.json`](.codex-previews/homepage-acceptance.json)。

### Explore、Collection、Play、Spotify 视觉统一（2026-12-10，日本时间）

按批准的四张[概念图](.codex-previews/app-visual-concepts/)更新实际页面，共用深棕背景、奶油白文字、铜橙操作色、Fraunces 标题和细分割线。公开页面统一使用首页的唱片标志与导航，顺序保留 **Explore → Collection → Play → Spotify**，当前页面以铜橙下划线标示。共用样式位于 [`record-pages.css`](src/record-pages.css)，由根路由独立加载；专辑详情弹窗、收藏浮层及店铺内页同步更新。

- **Explore**：桌面左侧地图，右侧城市选项与真实店铺列表；手机改为纵向排列。保留世界、洲、国家、城市导航、地图键盘操作和每家店的独立图标。
- **Collection**：木质唱片箱、纸质标签及最多三张真实封面叠放预览。只展示用户已有的箱子和唱片，保留挂载后读取浏览器收藏、创建、打开、移除唱片及删除箱子的行为；资料未加载时显示占位图形，不生成替代专辑。
- **Play**：模拟音源与 Spotify 共用相同木质唱机、直立封套、细线曲目表及 **Prev / Drop needle / Next / Collect** 控制；手机保留 Collect 文字。Edition 与 Label 分栏显示，内容字体大小一致。封套每 10 秒翻转及手动重置计时保持不变。模拟音源继续默认排在前面；Spotify 仍通过显式音源选择使用，SDK 会话生命周期及唱针交互坐标不变。
- **Spotify**：连接状态置于标题旁；搜索结果最终采用只显示专辑封面的专辑墙，具体交互与响应式列数见下节。**Recommended** 保持在全部结果与分页按钮下方，来自 Collection，最多五张，仅展示封面。搜索选择仍进入 Play，保留原有落针、Premium 询问和访客权限申请流程。

唱机与唱片箱使用同一张优化后的 [`walnut-texture.jpg`](src/assets/walnut-texture.jpg)；素材通过内置 imagegen 生成，完整提示词保存在 [`walnut-material-prompt.json`](.codex-previews/app-visual-concepts/walnut-material-prompt.json)。交互图形仍由网页元素绘制。

现有 **325 项测试通过**，TypeScript、相关文件 ESLint、生产构建及差异格式检查通过。本地浏览器 **36 项检查通过**：实际公开目录与隔离收藏数据覆盖桌面、320/390px 手机和 768px 平板、店铺详情、创建箱子、真实模拟音频输出、唱针鼠标/键盘操作、换面、收藏及首页展示；Spotify API/SDK 使用本地模拟，覆盖搜索结果、Recommended 位置、进入 Play、播放控制与跨音源会话复用，未登录真实 Spotify 账号。报告为 [`visual-refresh-acceptance.json`](.codex-previews/visual-refresh-acceptance.json) 与 [`visual-refresh-spotify-acceptance.json`](.codex-previews/visual-refresh-spotify-acceptance.json)。

### 最终界面改进：封面墙、首页比例与专辑自适应唱机（2026-12-10，日本时间）

在上述统一视觉基础上，以下五项为用户确认并已落实的最终效果：

- **Spotify：封面专辑墙**。搜索结果仅展示方形封面，移除可见的标题、歌手、年份、曲数及播放文字。桌面六列、较窄桌面五列、平板四列、手机两列。悬停或键盘聚焦时轻微浮起，点击封面进入 Play；按钮的无障碍名称保留播放/选择版本、专辑、歌手及版本资料。Recommended 保持在全部结果和分页按钮下方。
- **Explore：简化世界地图**。删除地图下方的大陆选项行，通过地图中的大陆区域进入下一层，保留六个大陆区域的鼠标操作及 Tab、Enter/空格键操作。
- **首页：90% 视觉比例**。调整桌面首页的导航、容器、字号、按钮、间距和滚动封面尺寸，让浏览器默认 100% 时呈现约 90% 缩放的效果。使用正常布局尺寸，无需改变浏览器缩放；手机首页独立适配，其他页面保留各自的布局。
- **Turntable：专辑自适应配色**。模拟音源和 Spotify 共用 [`PlayerSurface.tsx`](src/components/PlayerSurface.tsx) 的封面取色机制，唱机底座、唱盘外圈、唱臂细节及控制按钮随专辑配色，保留木纹和黑胶质感。取色时忽略透明像素、大片黑白边框及孤立色点，黑白封面使用中性色；取色失败、跨域限制或超时则回退至已有专辑配色。封面结果有界缓存，旧封面的异步加载不会覆盖当前专辑，也不会等待取色或重建播放会话。主要颜色变化使用柔和过渡，并尊重系统减少动态效果设置。
- **Collection：分层封面与柔和标签**。最多三张真实封面错位叠放，后方封面逐层抬高并轻微旋转，前方封面保持直立；悬停或键盘聚焦时稍微展开，只有一张时居中。标签使用柔和灰米色，盒名、数量和 Open box 居中排列。

本轮已有验收记录：**333 项测试通过**，包含封面取色、黑白/透明像素处理、按钮文字对比度、旧封面加载竞态及跨域读取失败回退；TypeScript、相关文件 ESLint、生产构建和差异格式检查通过。本地浏览器 **44 项检查通过**，覆盖上述布局、实际公开目录、隔离的浏览器收藏、真实模拟音频输出及唱针操作；Spotify API/SDK 使用本地模拟，未登录真实账号，真实 Spotify 账号播放仍待复验。验收报告为 [`visual-followup-acceptance.json`](.codex-previews/visual-followup-acceptance.json) 和 [`visual-followup-spotify-acceptance.json`](.codex-previews/visual-followup-spotify-acceptance.json)。

### 英日双语界面（2026-12-10，日本时间）

- **切换入口**：导航中在 Explore 左侧加入 **EN｜日本語** 按钮。默认英文，日文导航为 **探す → コレクション → 再生 → Spotify**；桌面与手机保持同一顺序。
- **界面范围**：首页、世界与地区地图、店铺详情、Collection、Play、Spotify、管理后台，以及专辑详情、收藏浮层、Premium 询问、访客权限申请、加载状态、操作反馈、错误提示和无障碍名称，接入统一的英日文案字典。地区、流派、数量、A/B 面提示和系统生成的版本说明同步本地化；浏览器标题、页面描述与 HTML `lang` 随语言更新。
- **选择持久化与服务端首屏**：使用 `vinylgroove-language` Cookie 保存选择，服务端按请求读取该值；刷新、跨页及 Spotify 授权返回后继续使用所选语言。未设置或无效值回退英文，避免日语用户先看到英文首屏。语言状态位于稳定的根布局中，切换不重新加载路由，不更换唱片 ID，也不重建播放器；当前专辑、播放进度、搜索结果、收藏及未提交的表单内容保持不变。
- **日语排版**：沿用深棕、奶油白和铜橙配色；日语正文使用 Noto Sans JP，标题使用 Noto Serif JP 搭配原有拉丁字体。调整日文行高、地图标签宽度和手机导航间距，保留首页约 90% 的桌面比例。
- **资料与原文**：专辑名、歌曲名、艺人名、厂牌、店名及用户自建箱名保留原值；地区和流派只翻译显示标签，路由参数、存储键、目录 ID 及管理表单提交值不变。外部自由介绍保留来源原文，不增加自动翻译；未来来源提供日文版本时优先展示日文。Genius 专辑介绍仍为待开发功能，本轮没有新增接入。
- **Spotify 申请邮件**：日文模式下 Gmail、Outlook 网页草稿及复制的申请求助文字使用日语，英文模式保留原有英文正文；收件人仍为 `fj.shu@outlook.com`，仅要求填写 Spotify 注册邮箱，不增加姓名字段，也不会自动发送。连接报告中的 HTTP 状态码、接口路径及技术 JSON 保留原始诊断信息。

主要实现位于 [`localization.ts`](src/lib/localization.ts)、[`translations/ja.ts`](src/lib/translations/ja.ts)、[`i18n.tsx`](src/lib/i18n.tsx)、[`language-context.ts`](src/lib/language-context.ts)、[`locale.functions.ts`](src/lib/locale.functions.ts)、[`LanguageSwitch.tsx`](src/components/LanguageSwitch.tsx) 与 [`access-email.ts`](src/lib/access-email.ts)。服务端异常兜底页面也按语言 Cookie 显示。

本轮 **343 项测试通过**，包含语言 Cookie、翻译参数、原始名称与外部文字保留、服务端渲染、界面状态不重置、已知错误提示、页面元信息和日文邮件草稿；TypeScript、相关文件 ESLint、生产构建及差异格式检查通过。本地浏览器 **38 项检查通过**，覆盖英日切换、320/390px 排版、地图原始路由参数、店铺详情、收藏状态、模拟音源实际音频输出、Spotify 模拟会话连续性、Premium/权限申请和语言刷新恢复；另以交替的英日 HTTP 请求确认服务端首屏语言隔离。Spotify API/SDK 使用本地模拟，未登录真实 Spotify 账号；管理登录与配置界面已验证，未使用真实管理员账号写入数据。

验收记录：[`japanese-acceptance.json`](.codex-previews/japanese-acceptance.json)、[`japanese-spotify-acceptance.json`](.codex-previews/japanese-spotify-acceptance.json) 与 [`japanese-ssr-acceptance.json`](.codex-previews/japanese-ssr-acceptance.json)。

## 六、待办事项

- [ ] 在 Play 界面引入 Genius 对当前专辑的介绍。
- [ ] 用 Discogs 实时数据填充东京唱片店的各流派箱。
- [ ] 显示真实封套与原版曲目表。
- [ ] 保存的 Discogs 唱片再次打开时能正确恢复。
- [ ] 验证 探索 → 唱片 → 收藏 的完整流程。
- [x] 将 Spotify 播放整合进主唱机页面，并实现 Play / Spotify 跨页共享播放会话。
- [ ] 使用真实 Spotify 账号复验修复后的跨页播放、断线恢复及长时间稳定性。
- [ ] 账号系统与云端同步收藏（未来）。

### 2026-12-12 日文首页文案

日文首页 Start digging 按钮改为 **レコードに出会う**；英文文案及其他页面的 Go digging 保持原样。

同次更新将《風繼續吹》从活动目录及已发布共享专辑中移除，替换为独立 ID 的《大熱》，并在浏览器收藏下一次加载时清除旧 ID。资料卡继续使用原有 RecordDialog / RecordMetadata，不改变版式、配色和字体。371 项测试、12 项隔离浏览器检查与生产构建通过；日文文案、新封面文件及浏览器收藏迁移需部署本次代码后在线上生效。
