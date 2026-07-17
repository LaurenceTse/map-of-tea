/**
 * 微信 JS-SDK 签名（可选）。
 * 在 Netlify 环境变量中配置：
 *   WECHAT_APP_ID
 *   WECHAT_APP_SECRET
 * 并将 map-of-tea.netlify.app 配进公众号「JS接口安全域名」。
 *
 * 未配置时返回 501，前端会回退到 HTML meta 分享卡片。
 */
import { createHash, randomBytes } from "node:crypto";

type TokenCache = { token: string; expiresAt: number };
type TicketCache = { ticket: string; expiresAt: number };

declare global {
  // eslint-disable-next-line no-var
  var __wechatTokenCache: TokenCache | undefined;
  // eslint-disable-next-line no-var
  var __wechatTicketCache: TicketCache | undefined;
}

function sha1(input: string) {
  return createHash("sha1").update(input).digest("hex");
}

async function getAccessToken(appId: string, appSecret: string) {
  const cached = globalThis.__wechatTokenCache;
  if (cached && cached.expiresAt > Date.now()) return cached.token;

  const url = `https://api.weixin.qq.com/cgi-bin/token?grant_type=client_credential&appid=${appId}&secret=${appSecret}`;
  const data = await fetch(url).then((res) => res.json()) as { access_token?: string; expires_in?: number; errmsg?: string };
  if (!data.access_token) throw new Error(data.errmsg ?? "access_token failed");
  globalThis.__wechatTokenCache = {
    token: data.access_token,
    expiresAt: Date.now() + Math.max(60, (data.expires_in ?? 7200) - 120) * 1000,
  };
  return data.access_token;
}

async function getJsApiTicket(accessToken: string) {
  const cached = globalThis.__wechatTicketCache;
  if (cached && cached.expiresAt > Date.now()) return cached.ticket;

  const url = `https://api.weixin.qq.com/cgi-bin/ticket/getticket?access_token=${accessToken}&type=jsapi`;
  const data = await fetch(url).then((res) => res.json()) as { ticket?: string; expires_in?: number; errmsg?: string };
  if (!data.ticket) throw new Error(data.errmsg ?? "jsapi_ticket failed");
  globalThis.__wechatTicketCache = {
    ticket: data.ticket,
    expiresAt: Date.now() + Math.max(60, (data.expires_in ?? 7200) - 120) * 1000,
  };
  return data.ticket;
}

export default async (request: Request) => {
  const appId = process.env.WECHAT_APP_ID;
  const appSecret = process.env.WECHAT_APP_SECRET;
  if (!appId || !appSecret) {
    return Response.json(
      { error: "WECHAT_APP_ID / WECHAT_APP_SECRET not configured" },
      { status: 501 },
    );
  }

  const incoming = new URL(request.url);
  const pageUrl = incoming.searchParams.get("url");
  if (!pageUrl) {
    return Response.json({ error: "missing url" }, { status: 400 });
  }

  try {
    const accessToken = await getAccessToken(appId, appSecret);
    const ticket = await getJsApiTicket(accessToken);
    const nonceStr = randomBytes(8).toString("hex");
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = sha1(
      `jsapi_ticket=${ticket}&noncestr=${nonceStr}&timestamp=${timestamp}&url=${pageUrl}`,
    );
    return Response.json({
      appId,
      timestamp,
      nonceStr,
      signature,
    });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "signature failed" },
      { status: 502 },
    );
  }
};
