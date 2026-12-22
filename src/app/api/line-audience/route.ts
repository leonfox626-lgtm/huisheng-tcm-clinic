import { NextResponse } from "next/server";
import { verifyAdminPassword } from "@/lib/clinic-storage";
import { fetchLineQuotaAndInsight, getLineAccessToken } from "@/lib/line-api";
import {
  pruneAudienceStore,
  readLineAudienceStore,
  summarizeAudience,
} from "@/lib/line-audience";

export async function GET(request: Request) {
  const pin = request.headers.get("x-admin-password");
  if (!verifyAdminPassword(pin)) {
    return NextResponse.json(
      { ok: false, error: "後台管理密碼驗證失敗。" },
      { status: 401 },
    );
  }

  const accessToken = await getLineAccessToken();
  const [{ store, storageReady }, lineStats] = await Promise.all([
    readLineAudienceStore(),
    accessToken
      ? fetchLineQuotaAndInsight(accessToken)
      : Promise.resolve({
          quota: { type: "unknown" as const, limit: 200, used: 0, remaining: 200 },
          insight: {
            available: false,
            date: null,
            followers: null,
            targetedReaches: null,
            blocks: null,
          },
        }),
  ]);

  return NextResponse.json(
    {
      ok: true,
      lineConfigured: Boolean(accessToken),
      quota: lineStats.quota,
      insight: lineStats.insight,
      audience: summarizeAudience(store, storageReady),
    },
    {
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    },
  );
}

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
      action?: string;
      mode?: "blocked" | "dormant_365d";
    };

    if (
      body.action !== "prune" ||
      (body.mode !== "blocked" && body.mode !== "dormant_365d")
    ) {
      return NextResponse.json(
        { ok: false, error: "不支援的操作類型。" },
        { status: 400 },
      );
    }

    const { removedCount, store } = await pruneAudienceStore(body.mode);
    return NextResponse.json({
      ok: true,
      removedCount,
      audience: summarizeAudience(store, true),
      message:
        removedCount > 0
          ? `已清理 ${removedCount} 筆無效／長期未互動名單紀錄。`
          : "目前沒有需要清理的紀錄。",
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "清理名單時發生錯誤。" },
      { status: 500 },
    );
  }
}
