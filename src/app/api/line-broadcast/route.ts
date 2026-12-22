import { NextResponse } from "next/server";
import { verifyAdminPassword } from "@/lib/clinic-storage";
import {
  fetchLineQuotaAndInsight,
  getLineAccessToken,
  sendLineMulticast,
} from "@/lib/line-api";
import {
  AUDIENCE_FILTER_LABELS,
  appendBroadcastLog,
  getRecipientIdsForFilter,
  readLineAudienceStore,
  summarizeAudience,
  type AudienceFilterKey,
} from "@/lib/line-audience";

const VALID_FILTERS: AudienceFilterKey[] = [
  "active_90d",
  "active_180d",
  "active_365d",
  "explicit_subscribed",
  "all_subscribed",
];

export async function POST(request: Request) {
  const pin = request.headers.get("x-admin-password");
  if (!verifyAdminPassword(pin)) {
    return NextResponse.json(
      { ok: false, error: "後台管理密碼驗證失敗。" },
      { status: 401 },
    );
  }

  try {
    const body = (await request.json()) as {
      filter?: AudienceFilterKey;
      message?: string;
    };

    const filter = body.filter;
    const message = (body.message || "").trim();

    if (!filter || !VALID_FILTERS.includes(filter)) {
      return NextResponse.json(
        { ok: false, error: "請選擇有效的病友篩選條件。" },
        { status: 400 },
      );
    }

    if (!message) {
      return NextResponse.json(
        { ok: false, error: "請先輸入要發送的推播訊息內容。" },
        { status: 400 },
      );
    }

    if (message.length > 2000) {
      return NextResponse.json(
        { ok: false, error: "訊息長度請控制在 2,000 字以內。" },
        { status: 400 },
      );
    }

    const accessToken = await getLineAccessToken();
    if (!accessToken) {
      return NextResponse.json(
        { ok: false, error: "尚未設定 LINE Messaging API 金鑰，無法發送。" },
        { status: 503 },
      );
    }

    const [{ store, storageReady }, { quota }] = await Promise.all([
      readLineAudienceStore(),
      fetchLineQuotaAndInsight(accessToken),
    ]);

    const recipientIds = getRecipientIdsForFilter(store, filter);
    if (recipientIds.length === 0) {
      return NextResponse.json(
        {
          ok: false,
          error: "目前符合此篩選條件的活躍病友為 0 人，未發送任何訊息（扣 0 則）。",
        },
        { status: 400 },
      );
    }

    if (quota.remaining !== null && recipientIds.length > quota.remaining) {
      return NextResponse.json(
        {
          ok: false,
          error: `本次預計發送 ${recipientIds.length} 人，已超過本月剩餘免費額度（剩 ${quota.remaining} 則），系統已自動攔截避免超額。請改選更精準的活躍篩選條件。`,
        },
        { status: 400 },
      );
    }

    const sendRes = await sendLineMulticast(recipientIds, message, accessToken);
    if (!sendRes.ok) {
      return NextResponse.json(
        { ok: false, error: sendRes.error || "LINE 推播發送失敗。" },
        { status: 502 },
      );
    }

    await appendBroadcastLog({
      sentAt: new Date().toISOString(),
      filterKey: filter,
      filterLabel: AUDIENCE_FILTER_LABELS[filter],
      recipientCount: sendRes.sentCount,
      preview: message.replace(/\s+/g, " ").slice(0, 70),
    });

    const [{ store: refreshedStore }, updatedLineStats] = await Promise.all([
      readLineAudienceStore(),
      fetchLineQuotaAndInsight(accessToken),
    ]);

    return NextResponse.json({
      ok: true,
      sentCount: sendRes.sentCount,
      message: `已精準發送給 ${sendRes.sentCount} 位活躍病友！`,
      quota: updatedLineStats.quota,
      insight: updatedLineStats.insight,
      audience: summarizeAudience(refreshedStore, storageReady),
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "發送推播時發生未預期錯誤。" },
      { status: 500 },
    );
  }
}
