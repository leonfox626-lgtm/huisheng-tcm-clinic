import { NextResponse } from "next/server";
import { verifyAdminPassword } from "@/lib/clinic-storage";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { password?: string };
    if (!verifyAdminPassword(body?.password)) {
      return NextResponse.json(
        { ok: false, error: "密碼錯誤，請重新輸入。" },
        { status: 401 },
      );
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { ok: false, error: "無效的請求格式。" },
      { status: 400 },
    );
  }
}
