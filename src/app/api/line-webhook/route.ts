import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { readServerClinicConfig } from "@/lib/clinic-storage";
import {
  formatShortDate,
  getTodayTaipeiString,
  parseDateParts,
} from "@/lib/date-utils";
import { getLineAccessToken } from "@/lib/line-api";
import {
  recordLineActivities,
  type LineUserActivityUpdate,
} from "@/lib/line-audience";
import { isDateInReturnPeriods } from "@/lib/normalize-config";
import {
  SESSION_TIMES,
  type ClinicConfig,
  type DoctorId,
  type ScheduleDay,
} from "@/types/clinic";

const SITE_URL = "https://huisheng-tcm-clinic.vercel.app";
const WELCOME_POSTER_URL = `${SITE_URL}/huisheng-website-qr-poster.png`;

interface LineWebhookEvent {
  type?: string;
  replyToken?: string;
  source?: {
    type?: string;
    userId?: string;
  };
  message?: {
    type?: string;
    text?: string;
  };
}

interface LineWebhookPayload {
  events?: LineWebhookEvent[];
}

function verifyLineSignature(
  rawBody: string,
  signature: string | null,
  secret: string,
): boolean {
  if (!signature) return false;
  const expected = crypto
    .createHmac("sha256", secret)
    .update(rawBody, "utf8")
    .digest("base64");
  const a = Buffer.from(signature, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function addDays(dateStr: string, offset: number): string {
  const { year, month, day } = parseDateParts(dateStr);
  const dt = new Date(Date.UTC(year, month - 1, day + offset));
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function doctorShort(id: DoctorId | null): string {
  if (id === "lin") return "林胡弘院長";
  if (id === "yu") return "余佳學醫師";
  return "休診";
}

function formatDayLine(day: ScheduleDay, filterDoc?: DoctorId): string {
  const parts: string[] = [];
  for (const s of SESSION_TIMES) {
    const doc = day.slots[s.key];
    if (!doc) continue;
    if (filterDoc && doc !== filterDoc) continue;
    parts.push(`${s.label}(${doc === "lin" ? "林" : "余"})`);
  }
  if (parts.length === 0) return "";
  const note = day.note ? ` ※${day.note}` : "";
  return `• ${formatShortDate(day.date)}：${parts.join("／")}${note}`;
}

function buildScheduleReply(config: ClinicConfig, queryText: string): string {
  const todayStr = getTodayTaipeiString();
  const tomorrowStr = addDays(todayStr, 1);
  const isOpenNow = isDateInReturnPeriods(todayStr, config.returnPeriods);

  const filterDoc: DoctorId | undefined =
    queryText.includes("林") && !queryText.includes("余")
      ? "lin"
      : queryText.includes("余") && !queryText.includes("林")
        ? "yu"
        : undefined;

  const lines: string[] = [];
  if (filterDoc) {
    lines.push(`【惠生中醫｜${doctorShort(filterDoc)}門診查詢】`);
  } else {
    lines.push("【惠生中醫｜最新返台看診檔期】");
  }

  lines.push(
    isOpenNow
      ? "狀態：目前返台看診中"
      : "狀態：目前休診中（海外期間）",
  );

  if (isOpenNow) {
    const schedMap = new Map(config.schedules.map((s) => [s.date, s]));
    const todaySched = schedMap.get(todayStr);
    const tomorrowSched = schedMap.get(tomorrowStr);

    const todayLine = todaySched ? formatDayLine(todaySched, filterDoc) : "";
    lines.push(
      todayLine
        ? `今日（${formatShortDate(todayStr)}）：${todayLine.replace(/^• [^：]+：/, "")}`
        : `今日（${formatShortDate(todayStr)}）：休診`,
    );
    const tmrLine = tomorrowSched ? formatDayLine(tomorrowSched, filterDoc) : "";
    lines.push(
      tmrLine
        ? `明日（${formatShortDate(tomorrowStr)}）：${tmrLine.replace(/^• [^：]+：/, "")}`
        : `明日（${formatShortDate(tomorrowStr)}）：休診`,
    );
  }

  const upcomingPeriods = config.returnPeriods.filter(
    (p) => p.endDate >= todayStr,
  );
  if (upcomingPeriods.length > 0) {
    lines.push("");
    lines.push("📅 近期返台檔期：");
    for (const p of upcomingPeriods) {
      const hasDays = config.schedules.some(
        (s) => s.date >= p.startDate && s.date <= p.endDate,
      );
      const range = `${formatShortDate(p.startDate)} ～ ${formatShortDate(p.endDate)}`;
      if (hasDays) {
        lines.push(`• ${range}`);
      } else {
        const note = p.label?.trim() || "排班確認中";
        lines.push(`• ${range}（${note}）`);
      }
    }
  }

  const upcomingDays = config.schedules
    .filter((s) => s.date >= todayStr)
    .map((s) => formatDayLine(s, filterDoc))
    .filter(Boolean)
    .slice(0, 6);

  if (upcomingDays.length > 0) {
    lines.push("");
    lines.push(
      filterDoc
        ? `🗓️ ${doctorShort(filterDoc)}近期門診：`
        : "🗓️ 近期開診班表（林=林胡弘 / 余=余佳學）：",
    );
    lines.push(...upcomingDays);
  }

  lines.push("");
  lines.push("⏰ 早診 09:00-12:00｜午診 14:30-17:30｜晚診 18:00-20:30");
  lines.push(`📋 完整月曆：${SITE_URL}/#schedule`);
  lines.push(`✅ 線上預約：${config.contact.bookingUrl}`);
  return lines.join("\n");
}

function buildBookingReply(config: ClinicConfig): string {
  return [
    "【惠生中醫｜預約掛號與看診規則】",
    "",
    "1. 本診所採「預約優先制」（無名額上限），現場掛號統一排在預約號碼之後。",
    "2. ★看診順序將以預約者優先，預約過號僅須等 2 至 3 位，請多加利用預約制度節省候診時間★",
    "",
    "⏰ 門診時段：",
    "• 早診：09:00 - 12:00",
    "• 午診：14:30 - 17:30",
    "• 晚診：18:00 - 20:30",
    "",
    `✅ 立即線上預約：\n${config.contact.bookingUrl}`,
    `📞 診所電話：${config.contact.phone}`,
  ].join("\n");
}

function buildLocationReply(config: ClinicConfig): string {
  const spots = config.contact.parkingSpots
    .map((s) => `• ${s.name}（${s.distance}）：${s.detail}`)
    .join("\n");
  const mapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    config.contact.mapQuery || config.contact.address,
  )}`;

  return [
    "【惠生中醫｜地址與周邊停車】",
    "",
    `📍 診所地址：${config.contact.address}`,
    `📞 診所電話：${config.contact.phone}`,
    "",
    "🅿️ 鄰近平面停車場：",
    spots,
    "",
    `🗺️ Google 地圖導航：\n${mapUrl}`,
  ].join("\n");
}

function buildDoctorsReply(config: ClinicConfig): string {
  const lines = [
    "【惠生中醫｜駐診醫師與專長】",
    "深耕中醫臨床近二十年，提供中醫全科整體調理：",
    "",
  ];
  for (const doc of config.doctors) {
    lines.push(`👨‍⚕️ ${doc.name}（${doc.title}）`);
    if (doc.specialtyGroups?.length) {
      for (const g of doc.specialtyGroups) {
        lines.push(`  ▸ ${g.department}：${g.items}`);
      }
    } else {
      lines.push(`  ▸ ${doc.specialty}`);
    }
    lines.push("");
  }
  lines.push(`📋 完整學經歷與專長：${SITE_URL}/#doctors`);
  return lines.join("\n");
}

function buildWelcomeReply(config: ClinicConfig): string {
  const todayStr = getTodayTaipeiString();
  const nextPeriod =
    config.returnPeriods.find((p) => p.endDate >= todayStr) ??
    config.returnPeriods[0];
  const periodText = nextPeriod
    ? `本次／近期返台檔期：${formatShortDate(nextPeriod.startDate)} ～ ${formatShortDate(nextPeriod.endDate)}`
    : "最新返台檔期請查看官方網站";

  return [
    "您好，歡迎加入【惠生中醫診所】官方 LINE！",
    "",
    `🗓️ ${periodText}`,
    `📍 地址：${config.contact.address}`,
    `📞 電話：${config.contact.phone}`,
    "",
    "您可以直接點下方選單，或輸入關鍵字即時查詢：",
    "• 輸入「診表」或「林醫師／余醫師」→ 查最新門診時間",
    "• 輸入「預約」→ 線上掛號連結與過號規則",
    "• 輸入「停車」→ 診所地圖與鄰近停車場",
    "• 輸入「醫師」→ 兩位醫師學經歷與主治專長",
    "• 輸入「訂閱通知」→ 優先接收下次返台開診通知",
    "",
    `🌐 官方網站：${SITE_URL}`,
  ].join("\n");
}

function buildQuickReplyItems() {
  return {
    items: [
      {
        type: "action",
        action: { type: "message", label: "📅 最新診表", text: "診表" },
      },
      {
        type: "action",
        action: { type: "message", label: "✅ 預約與規則", text: "預約" },
      },
      {
        type: "action",
        action: { type: "message", label: "🅿️ 地址與停車", text: "停車" },
      },
      {
        type: "action",
        action: { type: "message", label: "👨‍⚕️ 醫師專長", text: "醫師" },
      },
      {
        type: "action",
        action: {
          type: "message",
          label: "🔔 訂閱開診通知",
          text: "訂閱開診通知",
        },
      },
    ],
  };
}

function isSubscribeCommand(text: string): boolean {
  return /^(訂閱|訂閱通知|訂閱開診通知|開診通知|開啟通知|接收通知|我要通知)$/.test(
    text.trim(),
  );
}

function isUnsubscribeCommand(text: string): boolean {
  return /^(退訂|取消通知|取消訂閱|關閉通知|不要通知)$/.test(text.trim());
}

function routeUserMessage(config: ClinicConfig, rawText: string): string {
  const text = rawText.trim();

  if (isSubscribeCommand(text)) {
    return [
      "✅ 已為您開啟【惠生中醫返台開診通知】！",
      "",
      "每當林胡弘院長與余佳學醫師確定下一波返台看診檔期時，我們會優先發送通知給您。",
      "（日後若不想收到通知，隨時輸入「取消通知」即可關閉。）",
      "",
      `🌐 查看目前診表：${SITE_URL}/#schedule`,
    ].join("\n");
  }

  if (isUnsubscribeCommand(text)) {
    return [
      "🔕 已為您關閉開診推播通知。",
      "",
      "您平時仍可隨時點選下方選單免費查詢最新門診表；日後若想重新接收通知，只要輸入「訂閱通知」即可。",
    ].join("\n");
  }

  if (
    /診表|排班|看診|門診|休診|返台|幾點|時間|今天|明天|本週|本周|林醫師|余醫師|林胡弘|余佳學|開診/.test(
      text,
    )
  ) {
    return buildScheduleReply(config, text);
  }
  if (/預約|掛號|過號|現場|初診|報到/.test(text)) {
    return buildBookingReply(config);
  }
  if (/停車|地址|怎麼去|在哪|地圖|導航|交通|電話|聯絡/.test(text)) {
    return buildLocationReply(config);
  }
  if (
    /醫師|醫生|專長|主治|學經歷|感冒|失眠|婦科|男科|減重|過敏|腸胃/.test(text)
  ) {
    return buildDoctorsReply(config);
  }
  return [
    "感謝您的訊息！",
    "點選下方按鈕或輸入「診表」、「預約」、「停車」、「醫師」即可 24 小時自動查詢最新資訊。",
    "",
    `🌐 完整診表官網：${SITE_URL}`,
    `✅ 線上預約掛號：${config.contact.bookingUrl}`,
    `📞 若有個別看診問題，請於門診時間致電：${config.contact.phone}`,
  ].join("\n");
}

async function sendLineReply(
  replyToken: string,
  text: string,
  accessToken: string,
  options?: { leadingImageUrl?: string },
): Promise<void> {
  const messages: Record<string, unknown>[] = [];
  if (options?.leadingImageUrl) {
    messages.push({
      type: "image",
      originalContentUrl: options.leadingImageUrl,
      previewImageUrl: options.leadingImageUrl,
    });
  }
  messages.push({
    type: "text",
    text,
    quickReply: buildQuickReplyItems(),
  });

  await fetch("https://api.line.me/v2/bot/message/reply", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      replyToken,
      messages,
    }),
  });
}

export async function GET() {
  const hasSecret = Boolean(process.env.LINE_CHANNEL_SECRET?.trim());
  const hasAuth = Boolean(
    process.env.LINE_CHANNEL_ACCESS_TOKEN?.trim() ||
      process.env.LINE_CHANNEL_ID?.trim(),
  );
  return NextResponse.json({
    ok: true,
    service: "huisheng-line-webhook",
    configured: hasSecret && hasAuth,
  });
}

export async function POST(request: Request) {
  const rawBody = await request.text();
  const channelSecret = process.env.LINE_CHANNEL_SECRET?.trim() || "";

  if (!channelSecret) {
    return NextResponse.json(
      { ok: false, error: "LINE_CHANNEL_SECRET not configured" },
      { status: 503 },
    );
  }

  const signature = request.headers.get("x-line-signature");
  if (!verifyLineSignature(rawBody, signature, channelSecret)) {
    return NextResponse.json(
      { ok: false, error: "Invalid signature" },
      { status: 401 },
    );
  }

  let payload: LineWebhookPayload = {};
  try {
    payload = JSON.parse(rawBody) as LineWebhookPayload;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON" },
      { status: 400 },
    );
  }

  const events = Array.isArray(payload.events) ? payload.events : [];
  if (events.length === 0) {
    return NextResponse.json({ ok: true });
  }

  const accessToken = await getLineAccessToken();
  if (!accessToken) {
    return NextResponse.json(
      { ok: false, error: "Failed to acquire LINE access token" },
      { status: 503 },
    );
  }

  const { config } = await readServerClinicConfig();
  const activityUpdates: LineUserActivityUpdate[] = [];

  for (const ev of events) {
    const uid = ev.source?.userId?.trim();
    if (!uid) continue;

    if (ev.type === "unfollow") {
      activityUpdates.push({ userId: uid, type: "unfollow" });
    } else if (ev.type === "follow") {
      activityUpdates.push({ userId: uid, type: "follow" });
    } else if (ev.type === "message") {
      const text = ev.message?.type === "text" ? ev.message.text?.trim() || "" : "";
      if (text && isSubscribeCommand(text)) {
        activityUpdates.push({ userId: uid, type: "subscribe" });
      } else if (text && isUnsubscribeCommand(text)) {
        activityUpdates.push({ userId: uid, type: "unsubscribe" });
      } else {
        // Also records stickers, images, and any Rich Menu message taps!
        activityUpdates.push({ userId: uid, type: "interact" });
      }
    }
  }

  await Promise.all([
    Promise.all(
      events.map(async (ev) => {
        if (!ev.replyToken) return;
        if (ev.type === "follow") {
          await sendLineReply(
            ev.replyToken,
            buildWelcomeReply(config),
            accessToken,
            { leadingImageUrl: WELCOME_POSTER_URL },
          );
        } else if (
          ev.type === "message" &&
          ev.message?.type === "text" &&
          ev.message.text
        ) {
          const replyText = routeUserMessage(config, ev.message.text);
          await sendLineReply(ev.replyToken, replyText, accessToken);
        }
      }),
    ),
    recordLineActivities(activityUpdates).catch(() => {
      // Never fail webhook reply because of tracking storage
    }),
  ]);

  return NextResponse.json({ ok: true });
}
