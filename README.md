# pi-wechat-bridge

把微信私聊接到 pi 里的扩展。扫码登录后，微信消息会自动转给 pi，pi 的回复自动发回微信。

> 本项目 fork 自 [fyc09](https://github.com/fyc09) 的 pi-weixin-bridge，由 [linxuan-sys](https://github.com/linxuan-sys) 维护。

## 它做什么

- 微信私聊 → pi：文字、引用消息、语音转写、图片、文件、视频都会转成文本投给 pi，媒体附件会下载到本地并把路径写进消息
- pi → 微信：pi 这一轮的最终回复文本自动发回给最后发消息的微信用户
- 正在输入：pi 开始处理时微信侧显示「正在输入」，处理完取消
- 独占锁：同一个微信账号同一时间只允许一个 pi 实例接管，避免多个实例抢同一条消息

## 安装

```bash
pi install npm:pi-wechat-bridge
```

或直接写进 `~/.pi/agent/npm/package.json` 的依赖后执行 `pi update --extensions`。

装完在 pi 里执行 `/reload-plugins` 让它加载。

## 使用

### 1. 登录

```
/weixin-login
```

终端会打印二维码，用微信扫码确认。登录成功后账号信息存在 `~/.pi/agent/weixin/accounts/`。

### 2. 连接

```
/weixin-connect
```

开始轮询微信消息。**每次重启 pi 或执行 `/reload-plugins` 之后都要重新执行这一句**，插件不会自动重连。

### 3. 正常对话

用微信给这个账号发一条私聊消息，pi 这边会收到。之后 pi 的每条最终回复都会发回给这个微信用户。

想主动发消息：

```
/weixin-send 你好
```

## 命令

| 命令 | 作用 |
| --- | --- |
| `/weixin-login` | 扫码登录微信 |
| `/weixin-connect` | 连接消息轮询（需已登录） |
| `/weixin-disconnect` | 断开轮询，但不登出 |
| `/weixin-logout` | 退出当前微信登录 |
| `/weixin-status` | 查看已登录账户、连接状态、独占锁状态 |
| `/weixin-send <文本>` | 主动给微信用户发文本 |
| `/weixin-force-unlock` | 强制释放被别的 session 占住的独占锁 |

## 工具

pi 有一个工具 `weixin_send_file`，参数 `path` 是本地文件路径，按扩展名自动判断发图片、文件还是视频。前提是已经连接、并且有过微信消息确定接收者。

## 状态栏

连接后 pi 状态栏右侧会出现一个微信图标加当前状态：

- 已连接 / 已断开 / 登录中
- 后面跟锁图标表示独占锁，被别的 session 占用时会显示「被占用」

图标是 Nerd Font 私用区字符，终端需要装 Nerd Font（例如 JetBrainsMono Nerd Font）才能正常显示。

## 数据目录

全部在 `~/.pi/agent/weixin/`：

```
config.json      上次登录的账号 id
accounts.json    已登录账号列表
accounts/        每个账号的 token 等凭据
session.lock     独占锁文件
```

锁有心跳机制，10 秒续一次，30 秒没续上视为失效，可以被其他实例接管。如果 pi 异常退出留下锁，用 `/weixin-force-unlock` 清掉。

## 要求

- Node.js >= 18
- 需要 `@earendil-works/pi-coding-agent` 和 `@earendil-works/pi-ai`

## 许可

MIT

## 致谢

本项目 fork 自 [fyc09](https://github.com/fyc09) 的 pi-weixin-bridge。微信协议接入、扫码登录、媒体收发这些基础工作都是原作者打下来的，感谢原作者的开源。
