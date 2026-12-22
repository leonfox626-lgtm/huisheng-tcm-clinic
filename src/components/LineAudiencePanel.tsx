"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Clock,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
} from "lucide-react";
import { formatShortDate, getTodayTaipeiString } from "@/lib/date-utils";
import type { ClinicConfig } from "@/types/clinic";

type AudienceFilterKey =
  | "active_90d"
  | "active_180d"
  | "active_365d"
  | "explicit_subscribed"
  | "all_subscribed";

interface LineQuotaInfo {
  type: "limited" | "none" | "unknown";
  limit: number | null;
  used: number;
  remaining: number | null;
}

interface LineFollowersInsight {
  available: boolean;
  date: string | null;
  followers: number | null;
  targetedReaches: number | null;
  blocks: number | null;
}

interface LineBroadcastLog {
  id: string;
  sentAt: string;
  filterKey: AudienceFilterKey;
  filterLabel: string;
  recipientCount: number;
  preview: string;
}

interface AudienceSummary {
  updatedAt: string;
  storageReady: boolean;
  totalTracked: number;
  blockedCount: number;
  unsubscribedCount: number;
  dormantOver180dCount: number;
  dormantOver365dCount: number;
  countsByFilter: Record<AudienceFilterKey, number>;
  broadcastLogs: LineBroadcastLog[];
}

interface LineAudiencePanelProps {
  authedPin: string;
  config: ClinicConfig;
  showToast: (type: "success" | "error", text: string) => void;
}

const FILTER_OPTIONS: {
  key: AudienceFilterKey;
  title: string;
  desc: string;
  badge?: string;
}[] = [
  {
    key: "active_180d",
    title: "近 180 天（半年內）活躍病友",
    desc: "自動排除已封鎖、已退訂與超過半年未互動的沉睡帳號",
    badge: "推薦省額度",
  },
  {
    key: "active_90d",
    title: "近 90 天（3 個月內）高活躍病友",
    desc: "只發給最近三個月內曾查過診表或互動的常客",
  },
  {
    key: "explicit_subscribed",
    title: "主動點選「訂閱開診通知」病友",
    desc: "最精準名單，只發給主動按過通知按鈕的病友",
  },
  {
    key: "active_365d",
    title: "近 365 天（1 年內）有互動病友",
    desc: "適合年度或長假前的重要門診公告",
  },
  {
    key: "all_subscribed",
    title: "全部已追蹤且未封鎖病友",
    desc: "發給所有系統已記錄且未封鎖、未退訂的病友",
  },
];

function formatDateTimeTaipei(iso: string): string {
  try {
    return new Intl.DateTimeFormat("zh-TW", {
      timeZone: "Asia/Taipei",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 16);
  }
}

export default function LineAudiencePanel({
  authedPin,
  config,
  showToast,
}: LineAudiencePanelProps) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [quota, setQuota] = useState<LineQuotaInfo | null>(null);
  const [insight, setInsight] = useState<LineFollowersInsight | null>(null);
  const [audience, setAudience] = useState<AudienceSummary | null>(null);
  const [lineConfigured, setLineConfigured] = useState(true);

  const [selectedFilter, setSelectedFilter] =
    useState<AudienceFilterKey>("active_180d");
  const [messageText, setMessageText] = useState("");
  const [confirmingSend, setConfirmingSend] = useState(false);
  const [sending, setSending] = useState(false);
  const [pruning, setPruning] = useState(false);

  const loadData = useCallback(
    async (isManual = false) => {
      if (isManual) setRefreshing(true);
      else setLoading(true);
      try {
        const res = await fetch("/api/line-audience", {
          headers: { "x-admin-password": authedPin },
          cache: "no-store",
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          error?: string;
          lineConfigured?: boolean;
          quota?: LineQuotaInfo;
          insight?: LineFollowersInsight;
          audience?: AudienceSummary;
        };
        if (!res.ok || !data.ok) {
          showToast("error", data.error || "無法讀取 LINE 額度與名單資料。");
          return;
        }
        setLineConfigured(Boolean(data.lineConfigured));
        setQuota(data.quota ?? null);
        setInsight(data.insight ?? null);
        setAudience(data.audience ?? null);
        if (isManual) {
          showToast("success", "已更新最新 LINE 額度與活躍病友數據。");
        }
      } catch {
        showToast("error", "連線失敗，請稍後再試。");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [authedPin, showToast],
  );

  useEffect(() => {
    loadData(false);
  }, [loadData]);

  const recipientCount = audience?.countsByFilter[selectedFilter] ?? 0;
  const remainingQuota = quota?.remaining ?? null;
  const limitQuota = quota?.limit ?? 200;
  const usedQuota = quota?.used ?? 0;
  const usedPercent =
    limitQuota > 0 ? Math.min(100, Math.round((usedQuota / limitQuota) * 100)) : 0;
  const willExceedQuota =
    remainingQuota !== null && recipientCount > remainingQuota;
  const remainingAfterSend =
    remainingQuota !== null ? remainingQuota - recipientCount : null;

  const handleFillReturnTemplate = () => {
    const todayStr = getTodayTaipeiString();
    const upcomingPeriods = config.returnPeriods.filter(
      (p) => p.endDate >= todayStr,
    );
    const periodLines =
      upcomingPeriods.length > 0
        ? upcomingPeriods.map((p) => {
            const hasDays = config.schedules.some(
              (s) => s.date >= p.startDate && s.date <= p.endDate,
            );
            const range = `${formatShortDate(p.startDate)} ～ ${formatShortDate(p.endDate)}`;
            return hasDays
              ? `• ${range}`
              : `• ${range}（${p.label?.trim() || "排班確認中"}）`;
          })
        : ["• 最新檔期請見診所官網"];

    const text = [
      "【惠生中醫診所｜最新返台看診公告】",
      "",
      "各位病友您好，林胡弘院長與余佳學醫師最新返台看診檔期已更新：",
      ...periodLines,
      "",
      "⏰ 門診採「預約優先制」，歡迎提早線上掛號以節省候診時間：",
      `📋 完整月曆診表：https://huisheng-tcm-clinic.vercel.app/#schedule`,
      `✅ 立即線上預約：${config.contact.bookingUrl}`,
      `📞 診所電話：${config.contact.phone}`,
    ].join("\n");

    setMessageText(text);
    setConfirmingSend(false);
  };

  const handleSendBroadcast = async () => {
    if (!messageText.trim() || recipientCount === 0 || willExceedQuota) return;
    setSending(true);
    try {
      const res = await fetch("/api/line-broadcast", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-admin-password": authedPin,
        },
        body: JSON.stringify({
          filter: selectedFilter,
          message: messageText.trim(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        message?: string;
        error?: string;
        quota?: LineQuotaInfo;
        insight?: LineFollowersInsight;
        audience?: AudienceSummary;
      };

      if (!res.ok || !data.ok) {
        showToast("error", data.error || "推播發送失敗。");
        setConfirmingSend(false);
        return;
      }

      if (data.quota) setQuota(data.quota);
      if (data.insight) setInsight(data.insight);
      if (data.audience) setAudience(data.audience);
      setConfirmingSend(false);
      setMessageText("");
      showToast("success", data.message || "推播已發送完成！");
    } catch {
      showToast("error", "發送推播時發生連線錯誤。");
    } finally {
      setSending(false);
    }
  };

  const handlePrune = async (mode: "blocked" | "dormant_365d") => {
    setPruning(true);
    try {
      const res = await fetch("/api/line-audience", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-admin-password": authedPin,
        },
        body: JSON.stringify({ action: "prune", mode }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        message?: string;
        error?: string;
        audience?: AudienceSummary;
      };
      if (!res.ok || !data.ok) {
        showToast("error", data.error || "清理名單失敗。");
        return;
      }
      if (data.audience) setAudience(data.audience);
      showToast("success", data.message || "名單清理完成。");
    } catch {
      showToast("error", "清理名單時發生連線錯誤。");
    } finally {
      setPruning(false);
    }
  };

  if (loading) {
    return (
      <div className="rounded-3xl border border-[#E6DFD3] bg-white p-8 text-center text-sm text-[#5F6A64]">
        正在連線 LINE 讀取即時免費額度與活躍名單...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* 1. Live Quota & Active Audience Dashboard */}
      <div className="rounded-3xl border-2 border-[#244538]/20 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#244538] px-3 py-0.5 text-[11px] font-bold tracking-wider text-white">
              <Bell className="h-3.5 w-3.5" />
              LINE 官方帳號 @356roshr
            </span>
            <h2 className="font-serif-tc mt-2 text-lg font-bold text-[#1F2723] sm:text-xl">
              免費 200 則額度監控與活躍病友名單
            </h2>
          </div>

          <button
            type="button"
            onClick={() => loadData(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DDD5C7] bg-[#FAF7F2] px-3 py-2 text-xs font-semibold text-[#1F2723] hover:bg-[#EFEAE0] disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
            />
            {refreshing ? "更新中..." : "重新整理"}
          </button>
        </div>

        {!lineConfigured && (
          <div className="mt-4 rounded-2xl border border-[#E9BCBC] bg-[#FDF0F0] p-3.5 text-xs text-[#992B2B]">
            尚未偵測到 LINE Messaging API 環境變數，請確認 Vercel 已設定{" "}
            <code>LINE_CHANNEL_ID</code> 與 <code>LINE_CHANNEL_SECRET</code>。
          </div>
        )}

        {/* Quota Progress Box */}
        <div className="mt-4 rounded-2xl border border-[#DCE8E1] bg-[#F4F9F6] p-4">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-[#4E5953]">
                本月免費群發／推播剩餘額度（即時同步 LINE 官方）
              </div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-3xl font-bold text-[#244538]">
                  {remainingQuota !== null ? remainingQuota : "無上限"}
                </span>
                <span className="text-xs font-semibold text-[#5F6A64]">
                  {remainingQuota !== null
                    ? `則可用（本月已用 ${usedQuota} / ${limitQuota} 則）`
                    : `（本月已用 ${usedQuota} 則）`}
                </span>
              </div>
            </div>
            <div className="rounded-xl bg-white px-3 py-1.5 text-[11px] font-semibold text-[#244538] shadow-2xs">
              一對一聊天／自動回覆／底部選單：永久 0 則免費
            </div>
          </div>

          {remainingQuota !== null && (
            <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-[#DCE8E1]">
              <div
                className={`h-full rounded-full transition-all ${
                  usedPercent >= 85
                    ? "bg-[#C24136]"
                    : usedPercent >= 60
                      ? "bg-[#C9822B]"
                      : "bg-[#244538]"
                }`}
                style={{ width: `${usedPercent}%` }}
              />
            </div>
          )}
        </div>

        {/* Summary Stat Cards */}
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border border-[#EFEAE0] bg-[#FAF7F2] p-3.5">
            <div className="text-[11px] font-semibold text-[#6B756F]">
              LINE 官方總好友
            </div>
            <div className="mt-1 text-2xl font-bold text-[#1F2723]">
              {insight?.available && insight.followers !== null
                ? insight.followers
                : "—"}
            </div>
            <div className="mt-0.5 text-[11px] text-[#76807A]">
              {insight?.available && insight.targetedReaches !== null
                ? `可觸及 ${insight.targetedReaches} 人`
                : "LINE 每日統計更新"}
            </div>
          </div>

          <div className="rounded-2xl border border-[#D4E6DC] bg-[#F2F8F5] p-3.5">
            <div className="text-[11px] font-semibold text-[#244538]">
              近半年活躍病友
            </div>
            <div className="mt-1 text-2xl font-bold text-[#244538]">
              {audience?.countsByFilter.active_180d ?? 0}
            </div>
            <div className="mt-0.5 text-[11px] text-[#4E6B5E]">
              近 90 天：{audience?.countsByFilter.active_90d ?? 0} 人
            </div>
          </div>

          <div className="rounded-2xl border border-[#E5DEC9] bg-[#FCF9F0] p-3.5">
            <div className="text-[11px] font-semibold text-[#8A5A1A]">
              主動訂閱開診通知
            </div>
            <div className="mt-1 text-2xl font-bold text-[#8A5A1A]">
              {audience?.countsByFilter.explicit_subscribed ?? 0}
            </div>
            <div className="mt-0.5 text-[11px] text-[#9A7A4A]">
              病友點選「訂閱通知」
            </div>
          </div>

          <div className="rounded-2xl border border-[#EFEAE0] bg-[#FAF7F2] p-3.5">
            <div className="text-[11px] font-semibold text-[#6B756F]">
              自動排除（不扣額度）
            </div>
            <div className="mt-1 text-2xl font-bold text-[#6B756F]">
              {(audience?.blockedCount ?? 0) +
                (audience?.unsubscribedCount ?? 0) +
                (audience?.dormantOver180dCount ?? 0)}
            </div>
            <div className="mt-0.5 text-[11px] text-[#76807A]">
              封鎖 {audience?.blockedCount ?? 0}｜退訂{" "}
              {audience?.unsubscribedCount ?? 0}｜沉睡{" "}
              {audience?.dormantOver180dCount ?? 0}
            </div>
          </div>
        </div>

        {/* Privacy & Tracking Explanation */}
        <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-[#E6DFD3] bg-[#FAF7F2] p-3.5 text-xs leading-relaxed text-[#4E5953]">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#244538]" />
          <div>
            <strong className="text-[#1F2723]">自動累積與隱私保護機制：</strong>
            即日起，只要新舊好友點底部選單查診表、傳文字或貼圖、或點「🔔 訂閱開診通知」，系統就會自動記為活躍病友；若對方封鎖或輸入「取消通知」會自動剔除。名單僅以{" "}
            <strong>AES-256 加密</strong>保存匿名代號與互動日期，絕不儲存病患姓名或看診隱私。
          </div>
        </div>
      </div>

      {/* 2. Precision Broadcast Composer */}
      <div className="rounded-3xl border border-[#E6DFD3] bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-serif-tc text-lg font-bold text-[#1F2723]">
              精準篩選推播（只發給活躍病友）
            </h3>
            <p className="mt-0.5 text-xs text-[#5F6A64]">
              選擇要通知的活躍族群，系統會在送出前幫您算好扣除則數，超過免費 200 則會自動攔截。
            </p>
          </div>
          <button
            type="button"
            onClick={handleFillReturnTemplate}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#C5DBD0] bg-[#E9F1ED] px-3.5 py-2 text-xs font-semibold text-[#1F4033] hover:brightness-95"
          >
            <Sparkles className="h-3.5 w-3.5" />
            帶入最新返台開診公告
          </button>
        </div>

        {/* Filter Selector */}
        <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
          {FILTER_OPTIONS.map((opt) => {
            const count = audience?.countsByFilter[opt.key] ?? 0;
            const active = selectedFilter === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => {
                  setSelectedFilter(opt.key);
                  setConfirmingSend(false);
                }}
                className={`flex items-start justify-between gap-3 rounded-2xl border p-3.5 text-left transition ${
                  active
                    ? "border-[#244538] bg-[#F3F8F5] ring-1 ring-[#244538]"
                    : "border-[#E6DFD3] bg-[#FAF7F2] hover:border-[#C5DBD0]"
                }`}
              >
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-bold text-[#1F2723] sm:text-sm">
                      {opt.title}
                    </span>
                    {opt.badge && (
                      <span className="rounded-full bg-[#244538] px-2 py-0.5 text-[10px] font-semibold text-white">
                        {opt.badge}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-[#5F6A64]">
                    {opt.desc}
                  </p>
                </div>
                <div
                  className={`shrink-0 rounded-xl px-2.5 py-1 text-center ${
                    active
                      ? "bg-[#244538] text-white"
                      : "bg-white text-[#1F2723]"
                  }`}
                >
                  <div className="text-base font-bold leading-none">{count}</div>
                  <div className="mt-0.5 text-[10px] opacity-80">人</div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Message Input */}
        <div className="mt-4">
          <div className="mb-1.5 flex items-center justify-between">
            <label className="text-xs font-semibold text-[#4E5953]">
              推播公告內容（可先點右上角「帶入最新返台開診公告」再微調）
            </label>
            <span className="text-[11px] text-[#76807A]">
              {messageText.length} / 2000 字
            </span>
          </div>
          <textarea
            rows={7}
            value={messageText}
            onChange={(e) => {
              setMessageText(e.target.value);
              setConfirmingSend(false);
            }}
            placeholder="例如：【惠生中醫】下次返台看診日期為 1/27～2/2，現已開放線上預約掛號..."
            className="w-full rounded-2xl border border-[#DDD5C7] bg-[#FAF7F2] p-3.5 text-sm leading-relaxed text-[#1F2723] outline-none transition focus:border-[#244538] focus:bg-white"
          />
        </div>

        {/* Live Pre-Send Quota Calculator */}
        <div
          className={`mt-4 rounded-2xl border p-4 ${
            willExceedQuota
              ? "border-[#E9BCBC] bg-[#FDF0F0] text-[#992B2B]"
              : "border-[#DCE8E1] bg-[#F6FAF8] text-[#1F4033]"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold sm:text-sm">
            <div className="flex items-center gap-2">
              {willExceedQuota ? (
                <AlertTriangle className="h-4 w-4 shrink-0" />
              ) : (
                <Users className="h-4 w-4 shrink-0" />
              )}
              <span>
                本次預計發送：<strong>{recipientCount} 位活躍病友</strong>
                （扣除 {recipientCount} 則額度）
              </span>
            </div>
            {remainingAfterSend !== null && (
              <span>
                {willExceedQuota
                  ? `⚠️ 超出本月剩餘免費額度 ${Math.abs(remainingAfterSend)} 則（已自動鎖定）`
                  : `發送後本月還剩：${remainingAfterSend} / ${limitQuota} 則`}
              </span>
            )}
          </div>
        </div>

        {/* Two-step Send Button */}
        <div className="mt-4 flex flex-wrap items-center justify-end gap-2.5">
          {!confirmingSend ? (
            <button
              type="button"
              disabled={
                sending ||
                !messageText.trim() ||
                recipientCount === 0 ||
                willExceedQuota
              }
              onClick={() => setConfirmingSend(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#244538] px-5 py-3 text-xs font-semibold text-white shadow-xs transition hover:bg-[#1B352B] disabled:cursor-not-allowed disabled:opacity-45 sm:text-sm"
            >
              <Send className="h-4 w-4" />
              {recipientCount === 0
                ? "目前此名單為 0 人（待病友互動後自動入列）"
                : `準備發送給 ${recipientCount} 位活躍病友`}
            </button>
          ) : (
            <div className="flex w-full flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#DFB99B] bg-[#FFF8F2] p-3.5">
              <div className="text-xs font-semibold text-[#8A4725] sm:text-sm">
                確定要立即推播給{" "}
                <strong>{recipientCount} 位病友</strong>
                （將扣 {recipientCount} 則免費額度）嗎？
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={sending}
                  onClick={() => setConfirmingSend(false)}
                  className="rounded-xl border border-[#DDD5C7] bg-white px-4 py-2 text-xs font-semibold text-[#4E5953]"
                >
                  取消
                </button>
                <button
                  type="button"
                  disabled={sending}
                  onClick={handleSendBroadcast}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#A85D38] px-4 py-2 text-xs font-semibold text-white hover:bg-[#8E4B2B] disabled:opacity-60"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {sending ? "發送中..." : "確定立即發送"}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 3. Dormant Cleanup & Broadcast Logs */}
      <div className="grid gap-6 md:grid-cols-2">
        <div className="rounded-3xl border border-[#E6DFD3] bg-white p-5 shadow-xs">
          <h3 className="font-serif-tc text-base font-bold text-[#1F2723]">
            名單定期清理（保持名單精簡）
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-[#5F6A64]">
            系統推播時已會自動略過封鎖與沉睡用戶；若想讓追蹤名單更乾淨，也可一鍵清除這些舊紀錄（不會踢掉對方的 LINE，對方日後主動點選單仍會自動重新入列）。
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={pruning || (audience?.blockedCount ?? 0) === 0}
              onClick={() => handlePrune("blocked")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#EAC6C6] bg-[#FDF2F2] px-3.5 py-2 text-xs font-semibold text-[#992B2B] disabled:opacity-45"
            >
              <Trash2 className="h-3.5 w-3.5" />
              清除已封鎖紀錄（{audience?.blockedCount ?? 0}）
            </button>
            <button
              type="button"
              disabled={
                pruning ||
                (audience?.blockedCount ?? 0) +
                  (audience?.dormantOver365dCount ?? 0) ===
                  0
              }
              onClick={() => handlePrune("dormant_365d")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DDD5C7] bg-[#FAF7F2] px-3.5 py-2 text-xs font-semibold text-[#4E5953] disabled:opacity-45"
            >
              <Trash2 className="h-3.5 w-3.5" />
              清除逾 1 年未互動紀錄（
              {(audience?.blockedCount ?? 0) +
                (audience?.dormantOver365dCount ?? 0)}
              ）
            </button>
          </div>
        </div>

        <div className="rounded-3xl border border-[#E6DFD3] bg-white p-5 shadow-xs">
          <h3 className="font-serif-tc text-base font-bold text-[#1F2723]">
            最近推播紀錄
          </h3>
          {!audience?.broadcastLogs.length ? (
            <div className="mt-3 rounded-2xl border border-dashed border-[#DDD5C7] bg-[#FAF7F2] p-4 text-center text-xs text-[#76807A]">
              目前尚未透過後台發送過推播。
            </div>
          ) : (
            <div className="mt-3 space-y-2.5">
              {audience.broadcastLogs.slice(0, 6).map((log) => (
                <div
                  key={log.id}
                  className="rounded-2xl border border-[#EFEAE0] bg-[#FAF7F2] p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 font-semibold text-[#244538]">
                      <Clock className="h-3 w-3" />
                      {formatDateTimeTaipei(log.sentAt)}
                    </span>
                    <span className="rounded-full bg-[#E9F1ED] px-2 py-0.5 text-[11px] font-bold text-[#1F4033]">
                      發送 {log.recipientCount} 人
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] font-medium text-[#6B756F]">
                    條件：{log.filterLabel}
                  </div>
                  <div className="mt-1 line-clamp-2 text-[#1F2723]">
                    {log.preview}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
