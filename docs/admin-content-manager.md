# Explore 内容管理后台

本版提供单管理员网页后台。店铺和选品通过 Supabase PostgreSQL 保存，管理员通过 Supabase Auth 登录；普通访客继续使用现有本地收藏和 Spotify 授权。

## 1. 真实服务配置

1. 创建一个 Supabase 项目。
2. 在 Authentication → Users 创建你的邮箱密码账号，完成邮箱确认，并复制该用户的 **User UID**。在 Authentication 设置中关闭公开注册。
3. 在 SQL Editor 执行 [数据库迁移](../supabase/migrations/202611070001_catalog.sql)。它创建 `vg_` 前缀的数据表和服务端 RPC，启用 RLS，并禁止匿名/普通身份直接读写这些表或调用 RPC。
4. 复制 `.env.example` 为 `.env.local`，配置：

```dotenv
# 公共配置：Spotify 应用 Client ID
VITE_SPOTIFY_CLIENT_ID=your-spotify-client-id

# 以下均为服务端配置，不得使用 VITE_ 前缀
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-server-service-role-key
ADMIN_USER_ID=the-user-uid-created-above
DISCOGS_TOKEN=your-discogs-personal-access-token
```

`ADMIN_USER_ID` 是身份服务返回的用户 UID，不是邮箱。管理员每次读取私有内容或修改数据时，服务端都会向 Supabase Auth 验证身份，并与该 UID 比较。

5. 重启开发服务：

```bash
npm install
npm run dev -- --host 127.0.0.1 --port 8080
```

6. 打开 `http://127.0.0.1:8080/admin/login` 登录。第一次进入后台时，会自动初始化现有 48 座城市及 DragonGroove 内置的 20 张专辑，并保留原有 ID。初始化可安全重试，不会覆盖你后来修改的店铺。已初始化的目录可通过 [《大熱》替换命令](dragon-groove-catalog.md#updating-an-initialized-supabase-catalog) 更新，需要验证管理员身份；该命令按用户要求移除《風繼續吹》。

真实凭据必须由项目所有者配置。没有配置时，登录页展示具体缺少哪些变量，所有管理写入关闭，原有公开演示仍可使用。真实 Supabase 的迁移、身份服务和 Discogs 请求需要在配置完成后验收。

2026-11-07 配置检查：真实 Supabase 管理员账号（邮箱已确认）、迁移 RPC 和 Discogs 凭据检查通过，本地 8080 服务重启后已读取配置。内容库尚未初始化，首次登录会触发初始化；当次检查发现公开注册仍开启，需要在 Supabase Authentication 设置中关闭。此检查不代表真实 Spotify 播放或内容发布流程已经验收。

## 2. 创建和发布店铺

1. 进入 `/admin/shops`，点击 **Create shop**。
2. 填写店名、城市、简介，选择流派唱片箱。首版使用现有城市和流派列表。
3. 点击 **Add albums**，选择已有专辑，或搜索/导入 Discogs 专辑。
4. 为专辑指定唱片箱，填写策展理由，用 **Move up / Move down** 调整顺序。
5. 点击 **Save draft** 保存；点击 **Save & preview** 保存并查看私有预览。
6. 点击 **Save & publish** 保存并发布；访客下一次读取 Explore 时即可看到新版本。

同一专辑可以放进多家店，每家店的分箱、顺序和策展理由独立。同一家店不能重复加入同一专辑。

编辑已发布店铺时，旧发布版本保持可见，直到再次发布。发布操作通过数据库事务切换完整版本。未登录访客不能读取草稿或使用预览接口。

## 3. 导入 Discogs 资料

在专辑库或店铺编辑器的专辑选择区中，输入“艺人 + 专辑名称”，或者粘贴 Discogs Master / Release 链接。

- 搜索优先展示专辑（Master），不要求按压片国家、年份或载体选版本。
- Release 链接可作为曲目资料来源，不会变成独立的用户收藏单位。
- 后台读取完整曲目表，跳过标题分组，并展开子曲目。
- 不确定时长保留为空；模拟唱机使用标记过的估计值，Spotify 播放使用其真实时长。
- 同一专辑及相同曲目集合会复用已有专辑 ID，忽略曲序和可识别的重制标签。
- 曲目增加、缺少、重复次数不同、Live / Remix / Acoustic 等差异不会被直接合并。

导入失败或限流不会清空店铺编辑器。已导入的专辑留在共享专辑库，可以再次加入草稿；记得使用 Save draft 保存店铺中的未保存修改。

曲目身份基于保守的名称归一化和出现次数。跨语言异名、特殊套曲拆分等情况不承诺自动识别，需要管理员核对来源，不能只凭相似专辑标题确认。

## 4. 关联 Spotify

进入 `/admin/albums`，找到专辑后点击 **Match Spotify**。店铺编辑器也提供在单独标签页打开专辑库的链接，避免授权跳转丢失正在编辑的内容。

1. 使用现有 Spotify 应用连接你的 Spotify 账号。它与管理员账号独立。
2. Spotify Dashboard 中的回调仍为 `http://127.0.0.1:8080/spotify`，生产环境使用对应 HTTPS 地址。
3. 授权后会回到 `/admin/albums`；再次打开待关联专辑。
4. 搜索 Spotify 或粘贴 Spotify 专辑链接，选择候选。
5. 页面比较歌曲和出现次数，忽略顺序及可识别的重制标签。手动核对艺人、录音差异后勾选确认框。
6. 点击 **Confirm shared Spotify link**。服务端重新向 Spotify 读取完整清单并校验，匹配成功才保存全站共享关联。

匹配使用包含地区不可播曲目的完整清单；播放时再根据用户地区过滤。某位用户不可播放不会使全站映射失效。后台保存专辑 ID 和确认状态，不保存提交用于验证的 Spotify Access Token。

未关联的专辑仍能发布和收藏，公开页面会明确提示没有共享 Spotify 匹配，并保留模拟音频。普通用户原有的浏览器本地播放选择不会写入全站关联。

## 5. 下架与收藏兼容

店铺列表中的 **Archive** 会下架店铺。下架后，它不再出现在城市列表中，旧链接显示下架提示。已发布过的专辑仍可通过收藏 ID 查询。

现有 `tokyo~dragongroove`、`dragongroove.*`、演示唱片 ID 和 `wax-universe-collection` 本地收藏不变。新店铺与专辑使用稳定的 `shop.*` 和 `album.*` ID；查询不依赖 DragonGroove 前缀或城市名称。

普通用户收藏仍在浏览器本地，没有迁入云端。不同来源、浏览器和设备之间不会自动同步。

## 6. 缓存与外部服务限制

店铺、选品关系、策展文字和来源 ID 为持久内容；Discogs API 资料在独立缓存中保存。当前缓存设置为 **5 小时**，给六小时的新鲜度要求留出余量。过期时服务端尝试刷新；失败时隐藏过期字段，保留自己的店铺和收藏关系。相同资料的刷新合并请求，失败后短暂冷却，避免持续重试上游。

外部资料曲目集合变化后，已确认的 Spotify 关联会标记为需要重新核对。刷新不会覆盖店铺简介、分箱、顺序或策展理由。

初始化的 19 张专辑标明为 2026-11-04 的历史开发快照，与新导入的 Discogs API 缓存区分。封面和资料的公开使用范围需要另行核实，不应把现有开发素材视作已取得商业分发许可。

来源旁提供 “Data provided by Discogs” 及回链。VinylGroove independently uses the Discogs API. Discogs neither sponsors nor endorses this application. The Discogs trademark belongs to Zink Media, LLC.

使用真实 API 或公开发布前，请确认 [Discogs API 使用条款](https://support.discogs.com/hc/en-us/articles/360009334593-API-Terms-of-Use) 对缓存、图片和其他服务用途的适用范围；Spotify 还受其 [开发者政策](https://developer.spotify.com/policy) 和 Premium/开发模式条件限制。

## 7. 部署

- 使用现有 TanStack Start/Nitro 服务端运行环境，支持服务端 `fetch`、环境变量和 HTTP Cookie；不能仅托管静态文件。
- 在部署平台配置同名服务端环境变量，使用 HTTPS。不要把数据库特权凭据放进客户端构建变量。
- 当前默认构建为 Cloudflare Worker；在平台的 Secrets 中设置私有变量并保留 Node 兼容模式。若使用自建 Node 服务，可运行 `NITRO_PRESET=node-server npm run build`，再以同名运行时环境变量启动 `node .output/server/index.mjs`；`.env.local` 仅用于本地开发，不会自动随部署发布。
- 管理员会话使用 HttpOnly、SameSite Cookie，私有接口与预览响应设置 `Cache-Control: private, no-store`；退出后台会移除管理员会话，不清除本地收藏或 Spotify 授权。
- 上线前验证匿名请求不能写入内容、不能读取草稿，数据库匿名角色也不能直接调用管理 RPC。
- 生产部署前，在你自己的 Supabase 项目完成迁移、备份和恢复演练，并使用实际 Spotify/Discogs 凭据进行端到端验收。

## 8. 验证命令

```bash
npm test
npx tsc --noEmit
npm run build
```

数据库测试使用 PGlite 中的 PostgreSQL 内核执行同一份 SQL 迁移，验证草稿隔离、发布事务、去重、下架兼容及数据库权限。服务端测试验证唯一管理员校验、Cookie、受保护操作和过期资料处理。浏览器验收使用隔离的身份/资料测试服务，不等于已连接真实 Supabase 或实际 Spotify 音源。

## 9. 首版边界

本版不提供多管理员、真实库存、普通用户云端收藏、地图编辑、支付或音乐文件存储。缺少服务配置时不会提供伪造管理员登录或把内容写入不受保护的本地替代数据库。
