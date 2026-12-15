/**
 * 用户设置: ~/.pi/agent/wechat-settings.json
 *
 * 只读取, 不自动创建。文件缺失/为空/字段缺失/值非法时的默认值:
 *   wechatReceive = true ("YES", pi 的自动回复发回微信)
 *   startupMode   = "no" (启动不连接, 需要 /weixin-chat 或 /weixin-input)
 */
import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";

export type StartupMode = "auto" | "chat" | "input" | "no";

export interface WeixinSettings {
  wechatReceive: boolean;
  startupMode: StartupMode;
}

const MODES = new Set(["auto", "chat", "input", "no"]);

export function getSettingsPath(): string {
  return join(homedir(), ".pi", "agent", "wechat-settings.json");
}

export async function loadSettings(): Promise<WeixinSettings> {
  let raw: Record<string, unknown> = {};
  try {
    const data = JSON.parse(await readFile(getSettingsPath(), "utf8"));
    if (data && typeof data === "object") raw = data;
  } catch {}
  const field = (key: string) =>
    typeof raw[key] === "string" ? (raw[key] as string).trim().toLowerCase() : "";
  const mode = field("startupMode");
  return {
    wechatReceive: field("wechatReceive") !== "no",
    startupMode: (MODES.has(mode) ? mode : "no") as StartupMode,
  };
}
