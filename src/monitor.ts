/**
 * 消息监控（长轮询 getupdates）
 *
 * 工厂函数 createMonitor(state) 返回 startMonitor / stopMonitor
 * 收到消息后: 刷新 replyUserId/replyContextToken, 下载媒体, 立刻发给 pi
 *   - deliverAs: "followUp" 自动处理 idle(开新turn)/busy(排队)
 */
import { getUpdates, getConfig, DEFAULT_BASE_URL } from "./weixin-api.ts";
import { downloadInboundMedia } from "./media.ts";
import { extractTextBody } from "./utils.ts";
import type { WeixinState } from "./state.ts";

/**
 * 把文本追加进 pi 输入框, 返回是否成功
 * ctx 只在会话替换后失效, session_start / turn_start 会刷新
 */
function pushToEditor(state: WeixinState, text: string): boolean {
  const ctx = state.lastCtx;
  const ui = ctx?.ui;
  // 无 UI（print 模式）时 setEditorText 是空操作, 会丢消息, 退回自动发送
  if (!ui?.setEditorText || ctx.hasUI === false) return false;
  // 接在已有内容后面, 中间只加一个空格, 不换行不加符号
  const current = ui.getEditorText?.() ?? "";
  const sep = current && !/\s$/.test(current) ? " " : "";
  ui.setEditorText(current + sep + text);
  return true;
}

const MEDIA_LABELS: Record<number, string> = { 2: "图片", 4: "文件", 5: "视频" };
const MEDIA_FALLBACK: Record<number, string> = {
  2: "\n[收到图片消息]",
  4: "\n[收到文件消息]",
  5: "\n[收到视频消息]",
};

export function createMonitor(state: WeixinState) {
  function startMonitor() {
    if (!state.currentAccount?.token || !state.currentAccount.accountId) return;

    if (state.monitorAbortController) {
      state.monitorAbortController.abort();
    }
    state.monitorAbortController = new AbortController();
    const abortSignal = state.monitorAbortController.signal;

    let getUpdatesBuf = "";
    let failures = 0;

    async function poll() {
      if (abortSignal.aborted) return;

      try {
        const resp = await getUpdates({
          baseUrl: state.currentAccount!.baseUrl ?? DEFAULT_BASE_URL,
          token: state.currentAccount!.token,
          get_updates_buf: getUpdatesBuf,
        });

        // Session 过期（ret / errcode 任一为 -14 都算，服务端两种形态都出现过）
        if (resp.ret === -14 || resp.errcode === -14) {
          state.isConnected = false;
          state.pi.sendMessage({
            customType: "weixinbot-status",
            content: " 微信 Session 已过期，请使用 /weixin-login 重新登录",
            display: true,
          }, { deliverAs: "steer", triggerTurn: false });
          return;
        }

        if (resp.get_updates_buf) {
          getUpdatesBuf = resp.get_updates_buf;
        }

        // 处理消息
        if (resp.msgs && resp.msgs.length > 0) {
          for (const msg of resp.msgs) {
            // 忽略自己发的消息 (message_type === 2 是 BOT)
            if (msg.message_type === 2) continue;

            const fromUserId = msg.from_user_id ?? "";
            if (!fromUserId) continue;

            const textBody = extractTextBody(msg.item_list, state.deliveryMode === "editor");
            if (!textBody && (!msg.item_list || msg.item_list.length === 0)) continue;

            // 构建消息文本
            let messageText = textBody;

            // 下载媒体附件, 把路径写入消息
            for (const item of msg.item_list || []) {
              // 语音不下载附件，只用微信转写文字，不显示 .silk 路径
              if (item.type === 2 || item.type === 4 || item.type === 5) {
                try {
                  const savedPath = await downloadInboundMedia(item);
                  if (savedPath) {
                    const label = MEDIA_LABELS[item.type];
                    messageText = messageText
                      ? `${messageText}\n[${label}：${savedPath}]`
                      : `[${label}：${savedPath}]`;
                    continue;
                  }
                } catch {}
                // 下载失败, 保留占位符
                messageText += MEDIA_FALLBACK[item.type] || "";
              }
            }

            // 输入框模式下没有任何可投递内容（比如没识别出文字的语音）就静默跳过
            if (state.deliveryMode === "editor" && !messageText.trim()) continue;

            // 刷新回复目标 + 立刻发给 pi (followUp 自动处理 idle/busy)
            state.replyUserId = fromUserId;
            state.replyContextToken = msg.context_token;
            // 输入框模式: 填进编辑器, 由用户自己按回车
            const toEditor = state.deliveryMode === "editor" && pushToEditor(state, messageText);
            // 刷新 typing_ticket：不 await，网络慢也不会阻塞下面的消息投递
            getConfig({
              baseUrl: state.currentAccount!.baseUrl ?? DEFAULT_BASE_URL,
              token: state.currentAccount!.token,
              ilinkUserId: fromUserId,
              contextToken: msg.context_token,
            }).then(cfg => { state.typingTicket = cfg.typing_ticket ?? null; }).catch(() => {});
            if (!toEditor) {
              state.pi.sendUserMessage(
                [{ type: "text", text: messageText }],
                { deliverAs: "followUp" }
              );
            }
          }
        }
        // ret 非 0（非 -14 的业务错误）也要算失败，否则 100ms 空转
        failures = typeof resp.ret === "number" && resp.ret !== 0 ? failures + 1 : 0;
      } catch (err) {
        // 失败后退避，避免故障时每秒 10 次空转
        failures++;
      }

      // 继续轮询
      if (!abortSignal.aborted) {
        setTimeout(poll, failures ? Math.min(1000 * 2 ** (failures - 1), 30000) : 100);
      }
    }

    poll();
  }

  function stopMonitor() {
    if (state.monitorAbortController) {
      state.monitorAbortController.abort();
      state.monitorAbortController = null;
    }
  }

  return { startMonitor, stopMonitor };
}
