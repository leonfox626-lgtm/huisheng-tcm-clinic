let cachedToken: { token: string; expiresAt: number } | null = null;

export async function getLineAccessToken(): Promise<string> {
  const staticToken = process.env.LINE_CHANNEL_ACCESS_TOKEN?.trim();
  if (staticToken) return staticToken;

  const now = Date.now();
  if (cachedToken && cachedToken.expiresAt > now + 60_000) {
    return cachedToken.token;
  }

  const channelId = process.env.LINE_CHANNEL_ID?.trim() || "";
  const channelSecret = process.env.LINE_CHANNEL_SECRET?.trim() || "";
  if (!channelId || !channelSecret) return "";

  const res = await fetch("https://api.line.me/oauth2/v3/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      client_id: channelId,
      client_secret: channelSecret,
    }).toString(),
    cache: "no-store",
  });
  if (!res.ok) return "";
  const data = (await res.json()) as {
    access_token?: string;
    expires_in?: number;
  };
  if (!data.access_token) return "";

  cachedToken = {
    token: data.access_token,
    expiresAt: now + (data.expires_in ?? 900) * 1000,
  };
  return data.access_token;
}

export interface LineQuotaInfo {
  type: "limited" | "none" | "unknown";
  limit: number | null;
  used: number;
  remaining: number | null;
}

export interface LineFollowersInsight {
  available: boolean;
  date: string | null;
  followers: number | null;
  targetedReaches: number | null;
  blocks: number | null;
}

function getTokyoDateOffsetString(daysAgo: number): string {
  // LINE Insight API expects YYYYMMDD in UTC+9
  const ms = Date.now() + 9 * 60 * 60 * 1000 - daysAgo * 24 * 60 * 60 * 1000;
  const dt = new Date(ms);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}${m}${d}`;
}

export async function fetchLineQuotaAndInsight(accessToken: string): Promise<{
  quota: LineQuotaInfo;
  insight: LineFollowersInsight;
}> {
  const headers = { Authorization: `Bearer ${accessToken}` };

  const [quotaRes, consumptionRes] = await Promise.all([
    fetch("https://api.line.me/v2/bot/message/quota", {
      headers,
      cache: "no-store",
    }).catch(() => null),
    fetch("https://api.line.me/v2/bot/message/quota/consumption", {
      headers,
      cache: "no-store",
    }).catch(() => null),
  ]);

  let quotaType: LineQuotaInfo["type"] = "unknown";
  let limit: number | null = null;
  if (quotaRes?.ok) {
    const qJson = (await quotaRes.json().catch(() => ({}))) as {
      type?: string;
      value?: number;
    };
    if (qJson.type === "limited") {
      quotaType = "limited";
      limit = typeof qJson.value === "number" ? qJson.value : 200;
    } else if (qJson.type === "none") {
      quotaType = "none";
      limit = null;
    }
  }

  let used = 0;
  if (consumptionRes?.ok) {
    const cJson = (await consumptionRes.json().catch(() => ({}))) as {
      totalUsage?: number;
    };
    if (typeof cJson.totalUsage === "number") {
      used = cJson.totalUsage;
    }
  }

  const remaining =
    limit !== null ? Math.max(0, limit - used) : null;

  // Try yesterday, then 2 days ago for LINE Insight API
  let insight: LineFollowersInsight = {
    available: false,
    date: null,
    followers: null,
    targetedReaches: null,
    blocks: null,
  };

  for (const offset of [1, 2]) {
    const dateParam = getTokyoDateOffsetString(offset);
    try {
      const iRes = await fetch(
        `https://api.line.me/v2/bot/insight/followers?date=${dateParam}`,
        { headers, cache: "no-store" },
      );
      if (!iRes.ok) continue;
      const iJson = (await iRes.json()) as {
        status?: string;
        followers?: number;
        targetedReaches?: number;
        blocks?: number;
      };
      if (iJson.status === "ready") {
        insight = {
          available: true,
          date: `${dateParam.slice(0, 4)}-${dateParam.slice(4, 6)}-${dateParam.slice(6, 8)}`,
          followers: typeof iJson.followers === "number" ? iJson.followers : null,
          targetedReaches:
            typeof iJson.targetedReaches === "number"
              ? iJson.targetedReaches
              : null,
          blocks: typeof iJson.blocks === "number" ? iJson.blocks : null,
        };
        break;
      }
    } catch {
      // ignore insight failures
    }
  }

  return {
    quota: {
      type: quotaType,
      limit,
      used,
      remaining,
    },
    insight,
  };
}

export async function sendLineMulticast(
  userIds: string[],
  text: string,
  accessToken: string,
): Promise<{
  ok: boolean;
  sentCount: number;
  error?: string;
}> {
  const uniqueIds = Array.from(new Set(userIds.filter(Boolean)));
  if (uniqueIds.length === 0) {
    return { ok: false, sentCount: 0, error: "發送名單為空。" };
  }

  const BATCH_SIZE = 500; // LINE Multicast API max per request
  let sentCount = 0;

  for (let i = 0; i < uniqueIds.length; i += BATCH_SIZE) {
    const chunk = uniqueIds.slice(i, i + BATCH_SIZE);
    const res = await fetch("https://api.line.me/v2/bot/message/multicast", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        to: chunk,
        messages: [{ type: "text", text }],
      }),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      return {
        ok: false,
        sentCount,
        error: `LINE 推播失敗（HTTP ${res.status}）：${errBody.slice(0, 180)}`,
      };
    }

    sentCount += chunk.length;
  }

  return { ok: true, sentCount };
}
