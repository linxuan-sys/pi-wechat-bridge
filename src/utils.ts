/**
 * 纯工具函数（无副作用，不依赖运行时状态）
 */
import { join } from "node:path";
import { getStateDir } from "./weixin-auth.ts";
import type { WeixinMessage } from "./types.ts";

export function generateClientId(): string {
  const timestamp = Date.now().toString(36);
  const random = Math.random().toString(36).substring(2, 10);
  return `pi-weixin-${timestamp}-${random}`;
}

export function getSessionId(): string {
  if (process.env.PI_SESSION_ID) return process.env.PI_SESSION_ID;
  if (process.env.PI_INSTANCE_ID) return process.env.PI_INSTANCE_ID;
  const timestamp = Date.now().toString(36);
  const random = Math.random().toString(36).substring(2, 6);
  return `sess-${timestamp}-${random}`;
}

export function getConfigPath(): string {
  return join(getStateDir(), "config.json");
}

/**
 * 从消息中提取文本内容
 * plainVoice: 输入框模式用, 语音只给转写文字, 不包 [语音] 也不给占位
 */
export function extractTextBody(itemList?: WeixinMessage["item_list"], plainVoice = false): string {
  if (!itemList?.length) return "";

  for (const item of itemList) {
    // 文本消息
    if (item.type === 1 && item.text_item?.text != null) {
      let text = String(item.text_item.text);

      // 处理引用消息
      const ref = item.ref_msg;
      if (ref?.message_item) {
        const refType = ref.message_item.type;
        if (refType === 2 || refType === 3 || refType === 4 || refType === 5) {
          // 引用媒体消息，只取当前文本
        } else if (refType === 1 && ref.message_item.text_item?.text) {
          text = `[引用: ${ref.message_item.text_item.text}]\n${text}`;
        }
      }
      return text;
    }

    // 语音转文字（无转写时给占位，不下载 .silk）
    if (item.type === 3) {
      const voiceText = item.voice_item?.text;
      if (plainVoice) return voiceText ?? "";
      return voiceText ? `[语音]\n${voiceText}` : "[收到语音消息]";
    }
  }

  return "";
}
