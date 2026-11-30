# VinylGroove 产品开发汇总文档

---

## 一、产品概述与核心愿景

- **产品定位**：将实体黑胶唱片的独特仪式感与探索乐趣带入数字音乐世界。
- **品牌名称**：**VinylGroove**（原名 Wax Universe）。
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

---

## 六、待办事项

- [ ] 用 Discogs 实时数据填充东京唱片店的各流派箱。
- [ ] 显示真实封套与原版曲目表。
- [ ] 保存的 Discogs 唱片再次打开时能正确恢复。
- [ ] 验证 探索 → 唱片 → 收藏 的完整流程。
- [ ] 将 Spotify 播放整合进主唱机页面。
- [ ] 账号系统与云端同步收藏（未来）。
