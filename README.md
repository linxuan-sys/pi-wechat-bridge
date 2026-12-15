# pi-wechat-bridge

把微信私聊接进 [pi](https://github.com/earendil-works/pi) 的扩展。扫码登录之后，微信里发来的消息会自动转给 pi，pi 的回复自动发回微信，手机和终端之间不用再手动复制粘贴。

## 功能

- **启动行为可设置**：由 `~/.pi/agent/wechat-settings.json` 决定启动时连不连、用哪种投递方式，以及 pi 的回复要不要发回微信
- **两个投递模式**：消息可以直接触发 pi 处理（对话模式），也可以只填进 pi 的输入框、由你补完再按回车（输入框模式）
- **入站全类型**：文字、引用消息、语音转写、图片、文件、视频都会转成文本投给 pi，媒体附件下载到本地并把路径写进消息
- **出站全类型**：文本、图片、文件、视频都能发回微信，按扩展名自动判断类型
- **正在输入**：pi 开始处理时微信侧显示「正在输入」，处理完自动取消
- **独占锁**：同一个微信账号同一时间只允许一个 pi 实例接管，避免多个实例抢同一条消息
- **会话内路由**：回复自动发回最后一个给这个账号发消息的微信用户

## 安装

```bash
pi install npm:pi-wechat-bridge
```

装完在 pi 里执行 `/reload-plugins` 让它加载。

本地开发时可以直接把扩展目录写进 `~/.pi/agent/settings.json` 的 `extensions` 数组，pi 会读该目录 `package.json` 里的 `pi.extensions` 字段。

依赖只有 `qrcode-terminal`（终端里画登录二维码）。

## 设置

设置是一个独立文件：`~/.pi/agent/wechat-settings.json`，和运行时数据目录 `~/.pi/agent/weixin/` 分开。插件**只读取、不自动创建**，需要自己新建：

```json
{
  "wechatReceive": "YES",
  "startupMode": "no"
}
```

| 字段 | 取值 | 默认 | 说明 |
| --- | --- | --- | --- |
| `wechatReceive` | `YES` / `NO` | `YES` | 微信是否收到 pi 的消息。`NO` 时本轮自动回复不发回微信，变成微信 → pi 单向；`/weixin-send` 和 `weixin_send_file` 仍可主动发 |
| `startupMode` | `auto` / `chat` / `input` / `no` | `no` | pi 启动时的连接方式 |

`startupMode` 四个模式：

| 值 | 行为 |
| --- | --- |
| `auto` | 启动自动连接，投递方式沿用 `config.json` 里上次用的（对话或输入框；`chat`/`input` 启动连上后也会记为上次模式） |
| `chat` | 启动自动连接，对话模式，微信消息直接发给 pi |
| `input` | 启动自动连接，输入框模式，微信消息填进 pi 输入框 |
| `no` | 启动不连接，需要执行 `/weixin-chat` 或 `/weixin-input` |

- 文件不存在、内容为空、字段缺失或值不认识时按默认值跑：`wechatReceive=YES`、`startupMode=no`，也就是每次进来都要手动连接
- 取值不区分大小写、忽略首尾空格；`wechatReceive` 只认 `YES` / `NO`，`startupMode` 只认 `auto` / `chat` / `input` / `no`
- `wechatReceive` 每条回复实时读取，改完立即生效；`startupMode` 在会话启动时读取，改完要重启 pi 或 `/reload-plugins`
- 当前生效的值用 `/weixin-status` 查看

## 使用

### 1. 登录

```
/weixin-login
```

终端会打印一个二维码，用手机微信扫码并确认。登录成功后凭据落在 `~/.pi/agent/weixin/accounts/`，下次启动不用重新扫。

二维码有效期有限，过期会自动刷新，最多刷 3 次；3 次都过期就得重新执行 `/weixin-login`。

### 2. 连接

两个模式二选一，命令本身就会完成连接：

```
/weixin-chat     # 对话模式：消息直接发给 pi，自动开始处理
/weixin-input    # 输入框模式：消息填进 pi 的输入框，按回车才发给 pi
```

模式会写进 `config.json`，下次启动沿用。已经连接时再执行另一个命令只是切模式，不会重连、不会释放锁。

> 启动时连不连由设置的 `startupMode` 决定：`auto` 沿用上次模式、`chat`/`input` 指定模式，这三种在已登录且没有别的 pi 实例持锁时静默连上，不弹通知；`no`（默认）则不连接，要自己执行这两个命令。

### 3. 对话模式

微信发一条私聊消息，pi 这边立刻开始处理，这一轮的最终回复自动发回微信。pi 正在忙的时候消息会排队，处理完当前这轮接着做。

### 4. 输入框模式

微信消息不进对话，只填进 pi 的输入框，你可以接着手打、补上下文，按回车才发给 pi。

细节：

- 连续发多条会拼成一行，中间只加一个空格，不换行、不加符号
- 语音只填微信识别出来的文字，不显示 `[语音]` 标记；识别不出文字就什么都不填
- 图片、文件、视频仍然会下载，并在输入框里带上 `[图片：/tmp/...]` 这样的路径
- 输入框里已有的内容不会被覆盖，新内容接在后面

### 5. 主动发消息

```
/weixin-send 你好
```

发文本给最后给这个账号发过消息的微信用户。

## 命令

| 命令 | 说明 |
| --- | --- |
| `/weixin-login` | 扫码登录微信，已有可用凭据时直接复用 |
| `/weixin-chat` | 连接并切到对话模式，消息直接发给 pi |
| `/weixin-input` | 连接并切到输入框模式，消息填进输入框 |
| `/weixin-disconnect` | 断开轮询并释放锁，但不登出 |
| `/weixin-logout` | 退出当前微信登录，删除本地凭据 |
| `/weixin-status` | 查看已登录账户、连接状态、独占锁归属、当前设置 |
| `/weixin-send <文本>` | 主动给微信用户发一条文本 |
| `/weixin-force-unlock` | 强制释放被其他 session 占住的锁 |

## 工具

扩展注册了一个工具 `weixin_send_file`：

```json
{ "path": "/home/user/photo.jpg" }
```

`path` 是本地绝对路径，按扩展名判断发成图片、文件还是视频。前提是已经连接、并且有过微信消息确定接收者，否则会返回错误提示。

## 状态栏

连接后 pi 状态栏右侧会出现微信图标加当前状态：

| 显示 | 含义 |
| --- | --- |
| 已连接 · 对话 | 对话模式，消息自动触发 pi |
| 已连接 · 输入框 | 输入框模式，消息填进输入框 |
| 已断开 | 已登录但没连上 |
| 登录中... | 正在扫码登录 |
| 后面跟锁图标 | 独占锁；显示「被占用」说明锁在别的 session 手里 |

图标是 Nerd Font 私用区字符，终端需要装 Nerd Font（例如 JetBrainsMono Nerd Font）才能正常显示，否则只会看到方块或空白。

## 数据目录

全部在 `~/.pi/agent/weixin/`：

```
config.json      上次登录的账号 id、投递模式
accounts.json    已登录账号列表
accounts/        每个账号的 token、baseUrl 等凭据
session.lock     独占锁文件
```

`config.json` 两个字段：

```json
{
  "lastAccountId": "xxxxxxxx@im.bot",
  "deliveryMode": "auto"
}
```

`deliveryMode` 取值 `auto`（对话模式）或 `editor`（输入框模式），由 `/weixin-chat` 和 `/weixin-input` 写入。

用户设置不在这个目录，是独立的 `~/.pi/agent/wechat-settings.json`，见[设置](#设置)。

入站媒体下载在 `/tmp/weixin-inbound/`，文件名沿用微信侧的 `file_name`。

## 独占锁

锁文件记录 `pid`、`sessionId`、创建时间、最后心跳时间和账号 id。

- 心跳 10 秒续一次，超过 30 秒没续上视为失效
- 创建用 `O_EXCL` 原子写，两个实例同时抢只有一个能成功
- 锁失效（进程不在或心跳超时）时可以被其他实例直接抢占
- 正常退出、SIGINT、SIGTERM 都会主动释放

如果 pi 被强杀留下锁，用 `/weixin-force-unlock` 清掉。

## 目录结构

```
src/
  weixin.ts        扩展入口：注册命令和工具、turn 事件、typing 上报
  connection.ts    登录/连接/断开/状态栏/config.json 读写
  monitor.ts       长轮询 getupdates，收消息、下载媒体、投递
  messaging.ts     发文本和文件，AES-128-ECB 加密后上传 CDN
  media.ts         入站媒体下载解密，魔术字节判断图片/视频后缀
  weixin-api.ts    ilink/bot/* 接口封装和错误处理
  weixin-auth.ts   凭据落盘、扫码登录状态机
  lock-manager.ts  独占锁与心跳
  state.ts         模块间共享的运行时状态
  types.ts         微信协议类型定义
  utils.ts         纯工具函数：client id、文本提取
  settings.ts      用户设置读取：~/.pi/agent/wechat-settings.json
```

## 工作原理

```
微信 ──getupdates 长轮询──▶ monitor ──┬─ 对话模式 ─▶ sendUserMessage ─▶ pi 处理
                                      └─ 输入框模式 ─▶ 写入 pi 输入框 ─▶ 你按回车
pi 本轮结束 ──turn_end──▶ 把 assistant 文本发回微信
```

- 长轮询单次超时 35 秒，失败按 100ms、200ms、400ms 指数退避，上限 30 秒
- `stopReason === "toolUse"` 的中间消息不发，只等本轮最终回复
- 本轮以 error 或 aborted 结束且没有文本时，回一条 `[错误] ...` 兜底
- 入站媒体和出站文件都走微信 CDN，加解密用 AES-128-ECB + PKCS7

## 常见问题

**重启 pi 后没反应**
先看设置的 `startupMode`：默认是 `no`，启动不连接，执行 `/weixin-chat` 或 `/weixin-input` 即可；想启动自动连上就改成 `auto`、`chat` 或 `input`。如果状态栏显示「被占用」，说明另一个 pi 实例持着锁，关掉它或执行 `/weixin-force-unlock`。

**提示「微信 Session 已过期」**
凭据失效了，执行 `/weixin-login` 重新扫码。

**提示「微信已被其他 session 占用」**
另一个 pi 实例正持有锁。确认那个实例已经关掉，再执行 `/weixin-force-unlock`。

**发文件失败**
先确认已连接，并且这个账号收到过至少一条微信消息，否则插件不知道要发给谁。

**怎么让一条消息同时发给多个 pi**
先执行 `/weixin-force-unlock` 把锁删掉，再到另一个会话执行 `/weixin-chat` 或 `/weixin-input` 连上。两个会话都在轮询，同一条微信消息会各处理一遍，你也会收到两条回复。注意游标是各推各的，偶尔会有消息只落进其中一个会话。

**已经解锁了，怎么再上锁**
执行 `/weixin-disconnect` 断开，再执行 `/weixin-chat` 或 `/weixin-input` 重连，重连时会重新建锁；或者直接 `/reload-plugins`、重启 pi，启动时的自动接管会把锁建回来。前提是锁是空的，否则会被另一个实例占着。

**二维码显示成乱码**
终端字体或编码问题，换一个 UTF-8 终端即可；二维码本身不依赖 Nerd Font，只有状态栏图标依赖。

## 要求

- Node.js 22.6 以上（源码是 `.ts` 直接运行，依赖 Node 的类型剥离）
- `@earendil-works/pi-coding-agent` 和 `@earendil-works/pi-ai`（pi 自身提供）

## 许可

MIT

## 致谢

本项目的微信协议接入、扫码登录、媒体收发这些基础实现，参考了 [fyc09](https://github.com/fyc09) 的 pi-weixin-bridge，在此感谢原作者的开源。后续的投递模式、命令拆分和文档整理在此基础上完成，由 [linxuan-sys](https://github.com/linxuan-sys) 维护。
