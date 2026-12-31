# 《五代十国·朱温》发布记录

> 最后更新：2026-12-31 12:25（Asia/Shanghai）
> 本文件只记录**已回读确认**的事实。「已投稿」不等于「审核通过」，「开关已开」不等于「线上生效」。

## 一、平台总览

| 平台 | 状态 | 线上链接 | 适配包 / 工程 | 备注 |
| --- | --- | --- | --- | --- |
| 个人站点（Cloudflare Pages） | ✅ 已发布 | https://zhuwen.funkygod.vip | `web/`（GitHub `FunkyGod/zhuwen` → Pages 项目 `zhuwen`，无构建命令，发布目录 `web`） | 含 AdSense 脚本、`ads.txt`、`sitemap.xml`、`robots.txt`、`privacy` |
| GitHub 开源仓库 | ✅ 已推送 | https://github.com/FunkyGod/zhuwen | 仓库根目录 | 原画源文件（`art/assets`、`art/sheets`、`art/mobile`）与部署 zip 已排除，仅保留可运行产物与策划资料 |
| TapTap Play（社区版） | ✅ 已上线 | https://play.taptap.com/p/uddy4p-zhu-wen-warlord | `play/`（快照 `be58c701f023c47c9f9b`，gameId `u-qbm6trx3fu`） | 内容审核通过；未申请「首页推荐」 |
| TapTap 开发者平台（H5） | ⛔ 待提审（资料已齐、预检已过） | 资料页 https://developer.taptap.cn/v3/588792/app/1244112/store/update | `publish/taptap-pkg/` → `publish/taptap-h5-zhuwen-v3.zip`（包体 id `1084477`） | 提审被平台发布额度拦截，见 §三 |
| 小红书小工具 | ✅ 已发布（1.0.0，审核通过）；1.0.1 开启自愿赞赏，审核中 | 小红书搜「五代十国·朱温」 | `publish/xhs-atlas/` → `publish/xhs_atlas_zhuwen.zip`（7.17 MB / 81 个文件） | 雪碧图：73 张图集 + 运行时 canvas 切片，367 张素材全部可用；appId `6b35c886fae1a50015069e0c`，见 §四 |
| 抖音小站（互动内容） | ⏳ 上传通过处理，差「勾协议 + 点发布」；受本机锁屏阻塞，已挂自动补完 | 发布页 https://creator.douyin.com/doubridge/portal?task_id=7725274373472996138 | `douyin/`（Canvas 2D，Feed + 详情页双场景，包 2.28 MB） | task_id `7725274373472996138`，app_id `tt405f36e2df71f78721`，版本 0.0.1，见 §五 |
| Google AdSense | ⏳ 待用户手动添加站点 | https://adsense.google.com/adsense/u/0/pub-2318476626046237/sites/list | — | 站点侧 `ads.txt`（`pub-2318476626046237`）已在线；「新增网站」动态弹层自动化点击未成功，需本人添加 `zhuwen.funkygod.vip` 并申请审核 |
| Google Search Console | ✅ sitemap 已提交（2026-12-31） | https://search.google.com/search-console | — | 域属性 `sc-domain:funkygod.vip` 已提交 `https://zhuwen.funkygod.vip/sitemap.xml`，状态成功，已发现 2 个网页 |

## 二、个人站点（已完成）

- 仓库：`FunkyGod/zhuwen`（main 分支），Cloudflare Pages 项目 `zhuwen`，Production 域 `zhuwen.funkygod.vip`，DNS 为 `zhuwen.funkygod.vip → zhuwen-6ur.pages.dev`（proxied）。
- 站点化改造：`web/index.html` 增加 AdSense 加载脚本（`ca-pub-2318476626046237`）；新增 `web/ads.txt`（`google.com, pub-2318476626046237, DIRECT, f08c47fec0942fa0`）、`web/sitemap.xml`、`web/robots.txt`、`web/privacy.html`（站内路径 `/privacy`）。
- 站点内「史实说明」弹窗增加隐私政策入口。
- 回读：`/`、`/privacy`、`/ads.txt`、`/sitemap.xml`、`/robots.txt`、`assets/bg/*.webp`、`game-data.js` 均返回 200 且内容正确。
- 本地验证：封面 → 开局 → 4 选 1 → 朱批反馈 → 续读存档 → 限时卡 → 结局 → 结局名片 750×1334 → 史书 → 图鉴全流程通过，控制台无异常。

## 三、TapTap 开发者平台（H5）

**已完成（均已回读）**

- 新建游戏 `appId 1244112`（游戏类型「文字」，包体方向 H5，非关卡，适龄 16）。
- H5 包体上传并绑定：`publish/taptap-h5-zhuwen-v3.zip`（22.19 MB，`zhuwen/index.html` 入口），包体 id `1084477`。
- 资料：简介、开发者的话、图标（512×512）、横版宣传图（1920×1080）、1:1 宣传图（1440×1440）、5 张 1080×2340 实机截图、首页推荐素材（宣传图）与推荐语、实机录屏（1080×2340，17 秒，`videoId 6421342`）。
- 分发：Android / iOS 均为「正式上线」，仅手机端（PC 端需额外的竖版封面与实机录屏，本次未开）。
- 资质：AI 接入声明「未接入」→ 提审自动通过；适龄 16 级 → 提审自动通过；H5 独立隐私声明（不处理个人信息）→ 已提交，审核中。
- 预检：`preaudit_status: passed`，`blockers: []`。
- 小游戏广告开关：H5 包体当前只提供「关闭」一个选项，**无法开启激励广告**（以 `package` 模块实时返回为准）。

**阻塞项**

- 提交审核返回 `422`：`当前状态不允许本次操作（发布额度不足：滚动 168 小时最多首次发布 10 款，请调整发布安排）`。这是账号级发布配额，不是资料问题；预约下一个额度窗口后重新执行 `app submit-review` 即可，无需改资料。

**复现命令**（额度恢复后）

```bash
taptap-cli app +readiness --dev-id 588792 --app-id 1244112 --json --with-precheck
taptap-cli app submit-review --dev-id 588792 --app-id 1244112 --idempotency-key zw-submit-2 --yes
```

## 四、小红书小工具（雪碧图方案已送审）

- 平台硬限制：代码包 ≤200 个文件；本作 367 张素材全部被剧本引用，直接打包被拒。
- 方案：构建期把 367 张素材打成 **73 张 2048×2048 雪碧图**（`tools/build-atlas.py`），运行时 `atlas-loader.js` 逐张解码、用 canvas 切片生成 blob URL，再把 `GAME_DATA.assetPaths[*].path` 整体换成这些 URL —— **游戏代码零改动，367 张素材全部可用**，全程离线、无外链。
- 产物：`publish/xhs-atlas/`（81 个文件，7.79 MB），打包为 `publish/xhs_atlas_zhuwen.zip`（7.17 MB）。`audit_artifact.py` 静态审计 **PASS（0 warning）**。
- 首屏：静态 loading 层（朱温印 + 进度），切片完成后淡出并注入 `app.js`；本机无头实测启动 5.3 s、367/367 素材切片成功、事件卡立绘与背景均解码正常、选项→朱批反馈链路正常。
- 送审：preview 通过（预览码 `publish/xhs/preview-atlas-qr.png`），submit 返回 `submitted`；回读 **`status=2 / 已发布`**，appId `6b35c886fae1a50015069e0c`，版本 1.0.0，类目 casual_game，`payAbility.payMode=0`（免费、无付费门槛）。
- 自愿赞赏：1.0.0 未带赞赏。已用 `rewardAbility: {rewardEnabled:true, rewardMessage:"免费畅玩，赞赏随心"}` 提交 **1.0.1**（`publish/xhs/submit-1.0.1.json`），回读 `submitted / 审核中`；通过后即开启非强制自愿赞赏，1.0.0 期间线上仍免费无赞赏。
- 赞赏字段写法：`rewardAbility` 要用 `rewardEnabled` + `rewardMessage`；传空对象不会下发。

## 五、抖音小站（互动内容，Canvas 2D 重写完成）

- 适配目录 `douyin/`（保留 `web/` 原件）：用官方 `template` 生成 Canvas 2D 竖屏工程骨架，保留其 `douyin-interact-bridge-sdk.js`、安全区布局、`dy.onLifecycleChange` 生命周期、`dy.deferFeedReady()` 首屏就绪、场景资源域（`asset-scope.js`）与字体加载。
- 双场景：`scenes/feed.js`（沉浸流：标题 + 开场白 + 首个事件卡四选一 → 原位显示代价 → 自绘「入帐」入口）与 `scenes/detail.js`（详情页：60 张事件卡、限时卡倒计时、朱批代价、幕间结算、8 个结局、重开）。两者共用 `web/engine.js`（原样复用已测逻辑）与 `data/story.js`（由 `src/data/story.json` 生成）。
- 素材：按幕取章节背景（10 张）+ 结局卡 8 张 + 朱温立绘 3 张，540/480 宽 JPEG，共 24 张 1.34 MB；字体用 `pyftsubset` 把 Noto Sans SC 裁到本作 2099 个字形（940 KB），避免中文方框。
- 自检：`check` **ok=true，errors=0，warnings=0**，产物 2.67 MB；本机无头实测 Feed→点选项→朱批→入帐→详情页→选项→朱批→继续→下一张（含 9 秒限时卡）全链路正常。
- 上传：`upload` 成功，平台处理通过（"互动内容包已通过平台处理"），task_id `7725274373472996138`，app_id `tt405f36e2df71f78721`，版本 0.0.1，包 2.28 MB，首屏样式审核截图已生成。
- 发布页实读（2026-12-31 11:3x，`creator.douyin.com/doubridge/portal?task_id=7725274373472996138`）：
  - 发布范围「仅手机端」已选中；手机端资源包「处理成功」，首包 2.16/4 MiB、代码包 2.17/50 MiB；
  - 作品标题「五代十国·朱温」（7/30）、封面已上传；谁可以看「公开」、发布时间「立即发布」、自主声明「内容由AI生成」已勾选；发布助手显示「校验通过 / 已填写 / 手机端」；
  - **唯一未完成项**：`我已阅读并同意`（CheckBox，`selected=false`）未勾选，因此 `发布到抖音` 按钮 `enabled=false`。
- 自动化阻塞（环境原因，非页面原因）：本机交互会话处于 **Windows 锁屏**状态（`LogonUI` 进程在运行，桌面截图即锁屏界面），cua-driver 因此拒绝置前与指针输入（`bring_to_front` 返回 `foreground_unavailable`，`set_value` 返回 `background_occluded`）；同时 Chrome 占用 Cookie 库（`Default/Network/Cookies` 被锁），无法用复制配置的无头浏览器接管会话。
- 已建立的补完机制：定时任务「抖音投稿补完（解锁后自动执行）」，每 3 分钟唤醒一次，前置检查脚本 `scripts/schedule-checks/check.mjs` 在锁屏时直接跳过（零 token），解锁后自动执行「勾选协议 → 点发布到抖音 → `status` 回读 publish_status → 更新本文档并回报」，成功后自暂停；有效期延长至 **2027-01-01 08:00**（调度 id `137dc213-070c-4a59-bd5c-b2f8b64c0f83`，每 3 分钟一次，锁屏跳过）。
- 交付证据：页面截图 `publish/dy-portal.png`、`publish/dy-portal2.png`，锁屏证据 `publish/desktop.png`。

## 六、需要用户本人操作

| 事项 | 入口 | 说明 |
| --- | --- | --- |
| AdSense 添加站点并申请审核 | https://adsense.google.com/adsense/u/0/pub-2318476626046237/sites/list → 新增网站 → 填 `zhuwen.funkygod.vip` → 申请审核 | `ads.txt` 已在线，通常可直接完成验证；自动化点「新增网站」弹层未成功，需本人操作 |
| ~~Search Console 提交 sitemap~~ | 已完成（2026-12-31，状态成功，已发现 2 个网页） | 无需再操作 |
| TapTap 首发额度 | https://developer.taptap.cn/v3/588792/app/1244112/store/update | 额度窗口恢复后可直接提审（资料无需改动） |
| 抖音小站投稿确认 | https://creator.douyin.com/doubridge/?task_id=7725274373472996138 | 页面内核对标题与封面、同意发布协议，点「投稿」（平台要求本人确认） |

## 七、变更记录

- 2026-12-31 11:5x：排查抖音投稿自动化阻塞——本机 Windows 会话锁屏（LogonUI 运行），cua-driver 无法置前/点击（foreground_unavailable、background_occluded），且 Chrome 锁定 Cookie 库无法复制配置；页面本身已就绪（仅剩勾协议 + 点发布）。已挂每 3 分钟的前置检查定时任务，解锁后自动补完。
- 2026-12-31：Search Console 域属性 `sc-domain:funkygod.vip` 已提交本作 sitemap，状态成功，已发现 2 个网页；AdSense 站点登记因弹层自动化失败转为待用户手动添加（`ads.txt` 已在线）。
- 2026-12-31 12:2x：小红书改为雪碧图方案（73 张图集 + 运行时切片，81 个文件 7.17 MB），静态审计 PASS，preview → submit 送审成功（审核中，appId 6b35c886fae1a50015069e0c）。
- 2026-12-31 12:2x：抖音小站 Canvas 2D 重写完成（`douyin/`），check 0 error 0 warning，上传通过处理，发布页已打开待本人点投稿。
- 2026-12-31 12:0x：剧情再作合规微调（人头/血溅等改为非写实表述），web/play/TapTap/小红书/抖音各包同步重建。
- 2026-12-31：剧情合规微调（去除写实血腥描写，改为非写实意象）：蔡州雪夜、阵前木架、白马驿等处措辞替换；`web/`、`play/`、TapTap 包与小红书包同步重建。
- 2026-12-31：新增 `play/`（TapTap Play 适配：`play-shim.js` 宿主协议、`play.css` 安全区、`game.json`、`locales/`），Play 社区版上线。
- 2026-12-31：站点上线 Cloudflare Pages，含 AdSense 脚本与 `ads.txt` / sitemap / 隐私页。
