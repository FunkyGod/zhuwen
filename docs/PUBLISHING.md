# 《五代十国·朱温》发布记录

> 最后更新：2026-12-31 11:00（Asia/Shanghai）
> 本文件只记录**已回读确认**的事实。「已投稿」不等于「审核通过」，「开关已开」不等于「线上生效」。

## 一、平台总览

| 平台 | 状态 | 线上链接 | 适配包 / 工程 | 备注 |
| --- | --- | --- | --- | --- |
| 个人站点（Cloudflare Pages） | ✅ 已发布 | https://zhuwen.funkygod.vip | `web/`（GitHub `FunkyGod/zhuwen` → Pages 项目 `zhuwen`，无构建命令，发布目录 `web`） | 含 AdSense 脚本、`ads.txt`、`sitemap.xml`、`robots.txt`、`privacy` |
| GitHub 开源仓库 | ✅ 已推送 | https://github.com/FunkyGod/zhuwen | 仓库根目录 | 原画源文件（`art/assets`、`art/sheets`、`art/mobile`）与部署 zip 已排除，仅保留可运行产物与策划资料 |
| TapTap Play（社区版） | ✅ 已上线 | https://play.taptap.com/p/uddy4p-zhu-wen-warlord | `play/`（快照 `be58c701f023c47c9f9b`，gameId `u-qbm6trx3fu`） | 内容审核通过；未申请「首页推荐」 |
| TapTap 开发者平台（H5） | ⛔ 待提审（资料已齐、预检已过） | 资料页 https://developer.taptap.cn/v3/588792/app/1244112/store/update | `publish/taptap-pkg/` → `publish/taptap-h5-zhuwen-v3.zip`（包体 id `1084477`） | 提审被平台发布额度拦截，见 §三 |
| 小红书小工具 | ⛔ 未送审 | — | `publish/xhs/` → `publish/xhs_zhuwen.zip`（9.28 MB / 373 个文件） | 平台限制代码包 ≤200 个文件，本作 367 张美术素材超限，见 §四 |
| 抖音小站（互动内容） | ⛔ 未转换 | — | — | 现有实现是 DOM/HTML 图文，抖音小站要求 Canvas 2D 或游戏引擎工程，见 §五 |
| Google AdSense | ⏳ 待本人登录办理 | https://adsense.google.com/ | — | 站点与 `ads.txt` 已就绪，账号内「添加网站 → 验证 → 提交审核」需 Google 账号登录 |
| Google Search Console | ⏳ 待本人登录办理 | https://search.google.com/search-console | — | 域属性 `sc-domain:funkygod.vip` 已存在（DNS TXT 验证记录在册），需在该属性下提交 `https://zhuwen.funkygod.vip/sitemap.xml` |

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

## 四、小红书小工具

- 已按容器规范产出离线包：`publish/xhs/`（入口 `index.html` 在根目录，无外链，AdSense 已移除，367 张素材重采样到 600px 宽 / WebP q52，合计 9.6 MB），`audit_artifact.py` 静态审计 **PASS（0 warning）**。
- 代码包 `publish/xhs_zhuwen.zip`（9.28 MB，373 个文件）、图标 512×512、封面 900×1200（3:4）、简介 11 字、类目 `casual_game` 均已按规范准备；ZIP、图标、封面已上传拿到 fileId。
- **阻塞**：`preview` 接口返回 `代码包文件数量超过 200 个上限`。本作 367 张美术素材（表情差分 120、背景 70、动作分镜 60、角色 54、道具 28、UI 19、结局 16）全部被剧本引用，无法直接删减。
- 后续方案（二选一，任选其一即可通过）：① 图集化：把素材按 `bg/chars/props` 合并为 8–12 张雪碧图，运行时用 canvas 切片生成本地 URL；② 合成：预生成 60 张「卡面合成图」（背景 + 立绘 + 道具），替换 3 个独立图层。改造完成后重新打包、`preview` 扫码、`submit --confirm` 送审。

## 五、抖音小站（互动内容）

- 现状：现有实现为 DOM + CSS 的互动图文（`web/`），抖音小站的互动内容要求 Feed 与详情页拆分、`dy` SDK 接入安全区/首屏就绪/云存档，并以 Canvas 2D 或 Three.js 承接核心渲染；DOM 页面属于「待转换确认」入口，需重写渲染层，不能直接打包。
- 已尝试的可行路径：`play/` 里的 TapTap Play 适配层（存档走宿主 store、自动演示、安全区）已证明这套协议可复用；抖音侧需要把卡片渲染迁到 Canvas 2D（约 500–700 行），再走 `check → preview → upload → publish`。
- 本次未执行该重写，避免在未验证的画布版本上占用平台投稿机会（每个互动内容仅能投稿一次）。

## 六、需要用户本人操作

| 事项 | 入口 | 说明 |
| --- | --- | --- |
| AdSense 添加站点并申请审核 | https://adsense.google.com/ → 站点 → 添加网站 `zhuwen.funkygod.vip` | `ads.txt` 已在线，通常可直接完成验证；随后按提示申请审核 |
| Search Console 提交 sitemap | https://search.google.com/search-console → 属性 `funkygod.vip`（域）→ 站点地图 → 添加 `https://zhuwen.funkygod.vip/sitemap.xml` | 域级 TXT 验证记录已存在 |
| TapTap 首发额度 | https://developer.taptap.cn/v3/588792/app/1244112/store/update | 额度窗口恢复后可直接提审（资料无需改动） |

## 七、变更记录

- 2026-12-31：剧情合规微调（去除写实血腥描写，改为非写实意象）：蔡州雪夜、阵前木架、白马驿等处措辞替换；`web/`、`play/`、TapTap 包与小红书包同步重建。
- 2026-12-31：新增 `play/`（TapTap Play 适配：`play-shim.js` 宿主协议、`play.css` 安全区、`game.json`、`locales/`），Play 社区版上线。
- 2026-12-31：站点上线 Cloudflare Pages，含 AdSense 脚本与 `ads.txt` / sitemap / 隐私页。
