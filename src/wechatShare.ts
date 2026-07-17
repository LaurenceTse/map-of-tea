/**
 * 微信内分享：
 * 1) 无公众号签名时：依赖 index.html 的 og / itemprop，由微信抓取生成卡片
 * 2) 有签名接口时：调用 JS-SDK 自定义「发送给朋友 / 分享到朋友圈」
 *
 * 签名接口（可选）：GET /api/wechat-js-signature?url=<encodeURIComponent(location.href)>
 * 返回 { appId, timestamp, nonceStr, signature }
 */

export const WECHAT_SHARE = {
  title: "茶叶地图",
  desc: "茶无上品，适口为珍 · 从地图认识中国茶",
  timelineTitle: "茶叶地图｜茶无上品，适口为珍",
  imgUrl: "https://map-of-tea.netlify.app/share-cover.jpg",
  link: "https://map-of-tea.netlify.app/",
} as const;

declare global {
  interface Window {
    wx?: {
      config: (cfg: Record<string, unknown>) => void;
      ready: (fn: () => void) => void;
      error: (fn: (err: unknown) => void) => void;
      updateAppMessageShareData: (cfg: Record<string, unknown>) => void;
      updateTimelineShareData: (cfg: Record<string, unknown>) => void;
      onMenuShareAppMessage?: (cfg: Record<string, unknown>) => void;
      onMenuShareTimeline?: (cfg: Record<string, unknown>) => void;
    };
    __wxjs_environment?: string;
  }
}

export function isWeChatBrowser() {
  return typeof navigator !== "undefined" && /MicroMessenger/i.test(navigator.userAgent);
}

function loadWxScript() {
  return new Promise<void>((resolve, reject) => {
    if (window.wx) {
      resolve();
      return;
    }
    const existing = document.querySelector<HTMLScriptElement>('script[data-wechat-jssdk="1"]');
    if (existing) {
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener("error", () => reject(new Error("wx jssdk load failed")), { once: true });
      return;
    }
    const script = document.createElement("script");
    script.src = "https://res.wx.qq.com/open/js/jweixin-1.6.0.js";
    script.async = true;
    script.dataset.wechatJssdk = "1";
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("wx jssdk load failed"));
    document.head.appendChild(script);
  });
}

function applyShareData() {
  if (!window.wx) return;
  const link = WECHAT_SHARE.link;
  const imgUrl = WECHAT_SHARE.imgUrl;
  const appMessage = {
    title: WECHAT_SHARE.title,
    desc: WECHAT_SHARE.desc,
    link,
    imgUrl,
  };
  const timeline = {
    title: WECHAT_SHARE.timelineTitle,
    link,
    imgUrl,
  };

  try {
    window.wx.updateAppMessageShareData({
      ...appMessage,
      success: () => undefined,
      fail: () => {
        window.wx?.onMenuShareAppMessage?.(appMessage);
      },
    });
  } catch {
    window.wx.onMenuShareAppMessage?.(appMessage);
  }

  try {
    window.wx.updateTimelineShareData({
      ...timeline,
      success: () => undefined,
      fail: () => {
        window.wx?.onMenuShareTimeline?.(timeline);
      },
    });
  } catch {
    window.wx.onMenuShareTimeline?.(timeline);
  }
}

/** 在微信内尝试启用自定义分享；无签名时静默失败，仍可用 meta 卡片 */
export async function setupWeChatShare() {
  if (!isWeChatBrowser()) return;

  document.documentElement.classList.add("is-wechat");

  const pageUrl = window.location.href.split("#")[0];
  let signature: { appId: string; timestamp: number | string; nonceStr: string; signature: string } | null = null;

  try {
    const response = await fetch(`/api/wechat-js-signature?url=${encodeURIComponent(pageUrl)}`, {
      headers: { Accept: "application/json" },
    });
    if (response.ok) signature = await response.json();
  } catch {
    signature = null;
  }

  if (!signature?.appId || !signature.signature) return;

  try {
    await loadWxScript();
  } catch {
    return;
  }

  window.wx?.config({
    debug: false,
    appId: signature.appId,
    timestamp: signature.timestamp,
    nonceStr: signature.nonceStr,
    signature: signature.signature,
    jsApiList: [
      "updateAppMessageShareData",
      "updateTimelineShareData",
      "onMenuShareAppMessage",
      "onMenuShareTimeline",
    ],
  });

  window.wx?.ready(() => applyShareData());
  window.wx?.error(() => undefined);
}
