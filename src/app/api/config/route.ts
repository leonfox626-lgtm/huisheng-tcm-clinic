import { NextResponse } from "next/server";
import {
  readServerClinicConfig,
  saveServerClinicConfig,
  verifyAdminPassword,
} from "@/lib/clinic-storage";
import type { ClinicConfig } from "@/types/clinic";

export async function GET() {
  const { config, source } = await readServerClinicConfig();
  return NextResponse.json(
    { ok: true, config, source },
    {
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    },
  );
}

export async function POST(request: Request) {
  try {
    const headerPin = request.headers.get("x-admin-password");
    const body = (await request.json()) as {
      password?: string;
      config?: ClinicConfig;
    };

    const pin = headerPin ?? body?.password;
    if (!verifyAdminPassword(pin)) {
      return NextResponse.json(
        { ok: false, error: "後台管理密碼驗證失敗。" },
        { status: 401 },
      );
    }

    if (!body?.config || !body.config.contact || !Array.isArray(body.config.schedules)) {
      return NextResponse.json(
        { ok: false, error: "設定資料格式不完整。" },
        { status: 400 },
      );
    }

    const result = await saveServerClinicConfig(body.config);
    return NextResponse.json(result);
  } catch {
    return NextResponse.json(
      { ok: false, error: "儲存設定時發生錯誤。" },
      { status: 500 },
    );
  }
}
