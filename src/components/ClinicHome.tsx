"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CalendarCheck,
  Car,
  Check,
  Clock,
  Copy,
  ExternalLink,
  Info,
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
  ShieldCheck,
  Sparkles,
  Stethoscope,
} from "lucide-react";
import ScheduleSection from "@/components/ScheduleSection";
import { fetchLatestClinicConfig } from "@/lib/client-config";
import {
  formatShortDate,
  getTodayTaipeiString,
  groupIntoReturnStints,
} from "@/lib/date-utils";
import { isDateInReturnPeriods } from "@/lib/normalize-config";
import { SESSION_TIMES, type ClinicConfig } from "@/types/clinic";

interface ClinicHomeProps {
  initialConfig: ClinicConfig;
}

const REGISTRATION_SEQUENCE = [
  { num: 1, type: "現場" as const },
  { num: 2, type: "現場" as const },
  { num: 3, type: "預約" as const },
  { num: 4, type: "預約" as const },
  { num: 5, type: "現場" as const },
  { num: 6, type: "現場" as const },
  { num: 7, type: "預約" as const },
  { num: 8, type: "預約" as const },
  { num: 9, type: "現場" as const },
  { num: 10, type: "現場" as const },
];

export default function ClinicHome({ initialConfig }: ClinicHomeProps) {
  const [config, setConfig] = useState<ClinicConfig>(initialConfig);
  const [todayStr, setTodayStr] = useState<string>(
    initialConfig.updatedAt?.slice(0, 10) || "2026-11-30",
  );
  const [copiedAddr, setCopiedAddr] = useState(false);

  useEffect(() => {
    let active = true;
    fetchLatestClinicConfig(initialConfig).then((latest) => {
      if (!active) return;
      setTodayStr(getTodayTaipeiString());
      setConfig(latest);
    });
    return () => {
      active = false;
    };
  }, [initialConfig]);

  const isClinicOpenPeriodNow = useMemo(
    () => isDateInReturnPeriods(todayStr, config.returnPeriods),
    [todayStr, config.returnPeriods],
  );

  const nextReturnPeriod = useMemo(() => {
    return (
      config.returnPeriods.find((p) => p.endDate >= todayStr) ??
      config.returnPeriods[0] ??
      null
    );
  }, [config.returnPeriods, todayStr]);

  const nextStint = useMemo(() => {
    const stints = groupIntoReturnStints(config.schedules);
    return stints.find((s) => s.endDate >= todayStr) ?? stints[0] ?? null;
  }, [config.schedules, todayStr]);

  const showAnnouncement =
    config.announcement.enabled &&
    (config.announcement.title.trim().length > 0 ||
      config.announcement.message.trim().length > 0);

  const announcementTone =
    config.announcement.severity === "urgent"
      ? "bg-[#992B2B] text-white"
      : config.announcement.severity === "holiday"
        ? "bg-[#9B5523] text-white"
        : "bg-[#244538] text-white";

  const isExternalBooking = /^https?:\/\//i.test(config.contact.bookingUrl);
  const isExternalLine = /^https?:\/\//i.test(config.contact.lineUrl);
  const telHref = `tel:${config.contact.phone.replace(/[^0-9+]/g, "")}`;
  const mapQuery = encodeURIComponent(
    config.contact.mapQuery?.trim() || config.contact.address || "新竹市北區",
  );
  const mapEmbedUrl = `https://maps.google.com/maps?q=${mapQuery}&t=&z=15&ie=UTF8&iwloc=&output=embed`;
  const mapExternalUrl = `https://www.google.com/maps/search/?api=1&query=${mapQuery}`;

  const handleCopyAddress = async () => {
    try {
      await navigator.clipboard.writeText(config.contact.address);
      setCopiedAddr(true);
      setTimeout(() => setCopiedAddr(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF7F2] pb-24 text-[#1F2723] md:pb-0">
      {/* 1. Emergency / Typhoon / Holiday Announcement Banner (Auto-hides when disabled) */}
      {showAnnouncement && (
        <div
          role="alert"
          className={`sticky top-0 z-50 border-b border-black/10 ${announcementTone}`}
        >
          <div className="mx-auto flex max-w-6xl items-start gap-3 px-4 py-3 sm:items-center sm:px-6">
            {config.announcement.severity === "info" ? (
              <Info className="mt-0.5 h-5 w-5 shrink-0 sm:mt-0" />
            ) : (
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 sm:mt-0" />
            )}
            <div className="text-xs leading-relaxed sm:text-sm">
              {config.announcement.title && (
                <strong className="mr-2 font-bold">
                  {config.announcement.title}
                </strong>
              )}
              <span className="opacity-95">{config.announcement.message}</span>
            </div>
          </div>
        </div>
      )}

      {/* Header Navigation */}
      <header className="sticky top-0 z-40 border-b border-[#E6DFD3]/80 bg-[#FAF7F2]/92 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <a href="#" className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-[#A85D38] bg-[#A85D38] font-serif-tc text-sm font-bold tracking-widest text-white shadow-xs">
              惠生
            </div>
            <div>
              <div className="font-serif-tc text-lg font-bold tracking-wider text-[#1F2723] sm:text-xl">
                {config.contact.clinicName}
              </div>
              <div className="hidden text-[11px] text-[#66716B] sm:block">
                {config.contact.subtitle}
              </div>
            </div>
          </a>

          <nav className="hidden items-center gap-6 text-sm font-medium text-[#4E5953] md:flex">
            <a href="#schedule" className="transition hover:text-[#244538]">
              返台看診檔期
            </a>
            <a href="#booking" className="transition hover:text-[#244538]">
              看診時段與掛號
            </a>
            <a href="#doctors" className="transition hover:text-[#244538]">
              駐診醫師
            </a>
            <a href="#location" className="transition hover:text-[#244538]">
              交通與停車
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <a
              href={config.contact.bookingUrl || "#booking"}
              target={isExternalBooking ? "_blank" : undefined}
              rel={isExternalBooking ? "noopener noreferrer" : undefined}
              className="hidden rounded-xl bg-[#244538] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#1B352B] sm:inline-flex sm:items-center sm:gap-1.5 sm:text-sm"
            >
              <CalendarCheck className="h-4 w-4" />
              線上預約掛號
            </a>
            <Link
              href="/admin"
              className="rounded-xl border border-[#DFD7C9] bg-white px-3 py-2 text-xs font-medium text-[#5F6A64] transition hover:border-[#244538]/40 hover:text-[#244538]"
            >
              醫師後台
            </Link>
          </div>
        </div>
      </header>

      {/* 2. Hero Section + Prominent One-Click Action Buttons */}
      <section className="bg-herbal-paper relative overflow-hidden border-b border-[#E6DFD3]">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-12 lg:items-center lg:py-20">
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#D7CEBF] bg-white/90 px-3.5 py-1.5 text-xs font-medium text-[#244538] shadow-2xs">
              <Sparkles className="h-3.5 w-3.5 text-[#A85D38]" />
              新竹市北區・溫潤中醫調理・海外醫師定期返台駐診
            </div>

            <h1 className="font-serif-tc mt-5 text-3xl leading-[1.3] font-bold tracking-tight text-[#1F2723] sm:text-5xl">
              以溫潤醫道，
              <br />
              細心守護每一個日常節氣。
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-[#4E5953] sm:text-lg">
              惠生中醫診所由<strong>林胡弘醫師</strong>與<strong>余佳學醫師</strong>每月輪流返台親診。無掛號名額上限，結合現場與預約交替叫號機制，讓每位前來的朋友都能安心看診。
            </p>

            {/* Primary Prominent One-Click Action Buttons */}
            <div className="mt-8 grid gap-3 sm:flex sm:flex-wrap">
              <a
                href={config.contact.bookingUrl || "#booking"}
                target={isExternalBooking ? "_blank" : undefined}
                rel={isExternalBooking ? "noopener noreferrer" : undefined}
                className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#244538] px-6 py-4 text-base font-semibold text-white shadow-md shadow-[#244538]/15 transition hover:-translate-y-0.5 hover:bg-[#1B352B]"
              >
                <CalendarCheck className="h-5 w-5" />
                線上預約掛號
                {isExternalBooking && <ExternalLink className="h-4 w-4 opacity-80" />}
              </a>

              <a
                href={config.contact.lineUrl || "#line-official"}
                target={isExternalLine ? "_blank" : undefined}
                rel={isExternalLine ? "noopener noreferrer" : undefined}
                className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#06B850] px-6 py-4 text-base font-semibold text-white shadow-md shadow-[#06B850]/15 transition hover:-translate-y-0.5 hover:bg-[#059E45]"
              >
                <MessageCircle className="h-5 w-5" />
                加入官方 LINE
              </a>

              <a
                href={telHref}
                className="inline-flex items-center justify-center gap-2 rounded-2xl border-2 border-[#244538]/25 bg-white px-6 py-4 text-base font-semibold text-[#1F2723] transition hover:-translate-y-0.5 hover:border-[#244538] hover:bg-[#F7F3EC]"
              >
                <Phone className="h-5 w-5 text-[#A85D38]" />
                撥打診所電話
                <span className="text-sm font-medium text-[#5F6A64]">
                  {config.contact.phone}
                </span>
              </a>
            </div>
          </div>

          {/* Right Highlight Card: Next Return Stint & Quick Hours */}
          <div className="lg:col-span-5">
            <div className="rounded-3xl border border-[#E2D9CA] bg-white/95 p-6 shadow-lg shadow-[#244538]/5 sm:p-7">
              <div className="flex items-center justify-between border-b border-[#EFEAE0] pb-4">
                <div>
                  <div className="text-xs font-semibold tracking-wider text-[#A85D38]">
                    近期返台看診速覽
                  </div>
                  <div className="font-serif-tc mt-1 text-xl font-bold text-[#1F2723]">
                    最新看診檔期
                  </div>
                </div>
                <div className="rounded-2xl bg-[#E9F1ED] p-3 text-[#244538]">
                  <Stethoscope className="h-6 w-6" />
                </div>
              </div>

              {nextReturnPeriod ? (
                <div
                  className={`mt-5 rounded-2xl border p-4 ${
                    isClinicOpenPeriodNow
                      ? "border-[#DCE6E0] bg-[#F5F9F7]"
                      : "border-[#EACCB8] bg-[#FBF3EC]"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                        isClinicOpenPeriodNow
                          ? "bg-[#244538] text-white"
                          : "bg-[#A85D38] text-white"
                      }`}
                    >
                      {isClinicOpenPeriodNow
                        ? "目前返台看診中"
                        : "目前休診中（海外期間）"}
                    </span>
                    {nextStint && (
                      <div className="flex flex-wrap gap-1">
                        {nextStint.doctors.map((docId) => (
                          <span
                            key={docId}
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold text-white ${
                              docId === "lin" ? "bg-[#244538]" : "bg-[#A85D38]"
                            }`}
                          >
                            {docId === "lin" ? "林胡弘 醫師" : "余佳學 醫師"}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="mt-2.5 text-xs font-semibold text-[#5F6A64]">
                    {isClinicOpenPeriodNow
                      ? "本次返台看診期間"
                      : "下次返台看診期間"}
                  </div>
                  <div className="mt-0.5 text-lg font-bold text-[#1F2723]">
                    {formatShortDate(nextReturnPeriod.startDate)}
                    {nextReturnPeriod.startDate !== nextReturnPeriod.endDate &&
                      ` ～ ${formatShortDate(nextReturnPeriod.endDate)}`}
                  </div>
                  <a
                    href="#schedule"
                    className="mt-3 inline-flex items-center text-xs font-semibold text-[#244538] underline-offset-4 hover:underline"
                  >
                    查看期間內每日早／午／晚診排班 →
                  </a>
                </div>
              ) : (
                <div className="mt-5 rounded-2xl border border-[#EACCB8] bg-[#FBF3EC] p-4 text-sm text-[#8A4725]">
                  目前休診中，近期返台看診日期更新中，歡迎加入官方 LINE{" "}
                  <strong>{config.contact.lineIdLabel}</strong> 接收最新開診通知。
                </div>
              )}

              <div className="mt-5 space-y-2.5 text-sm">
                <div className="text-xs font-semibold tracking-wider text-[#76807A]">
                  常態看診時段
                </div>
                {SESSION_TIMES.map((s) => (
                  <div
                    key={s.key}
                    className="flex items-center justify-between rounded-xl bg-[#FAF7F2] px-3.5 py-2.5"
                  >
                    <span className="font-semibold text-[#244538]">
                      {s.label}
                    </span>
                    <span className="font-mono text-sm font-medium text-[#1F2723]">
                      {s.time}
                    </span>
                  </div>
                ))}
              </div>

              <div className="mt-4 flex items-center gap-2 rounded-xl bg-[#FBF0E8] px-3.5 py-2.5 text-xs font-medium text-[#8A4725]">
                <ShieldCheck className="h-4 w-4 shrink-0" />
                無掛號名額上限・現場與預約採「兩號交替制」
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Interactive Return Schedule Calendar & Timetable */}
      <ScheduleSection
        doctors={config.doctors}
        returnPeriods={config.returnPeriods}
        schedules={config.schedules}
        todayStr={todayStr}
      />

      {/* 4. Clinic Hours & Alternating Registration Rules (#booking) */}
      <section
        id="booking"
        className="scroll-mt-24 border-y border-[#E6DFD3] bg-[#F4EFE6]/70 py-14 sm:py-20"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#D9CFC0] bg-white px-3.5 py-1 text-xs font-medium text-[#244538]">
              <Clock className="h-3.5 w-3.5" />
              就診須知與掛號方式
            </div>
            <h2 className="font-serif-tc mt-3 text-2xl font-bold text-[#1F2723] sm:text-3xl">
              看診時段與掛號規則說明
            </h2>
          </div>

          <div className="mt-8 grid gap-6 lg:grid-cols-12">
            {/* Hours Card */}
            <div className="rounded-3xl border border-[#E6DFD3] bg-white p-6 shadow-xs lg:col-span-5">
              <h3 className="font-serif-tc text-xl font-bold text-[#1F2723]">
                門診看診時段
              </h3>
              <p className="mt-1 text-xs text-[#6B756F]">
                實際開診日期依兩位醫師返台檔期表為準
              </p>

              <div className="mt-5 space-y-3">
                {SESSION_TIMES.map((s) => (
                  <div
                    key={s.key}
                    className="flex items-center justify-between rounded-2xl border border-[#EFEAE0] bg-[#FAF7F2] px-4 py-3.5"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#244538] text-xs font-bold text-white">
                        {s.label.slice(0, 1)}
                      </span>
                      <span className="font-semibold text-[#1F2723]">
                        {s.label}
                      </span>
                    </div>
                    <span className="font-mono text-base font-bold text-[#244538]">
                      {s.time}
                    </span>
                  </div>
                ))}
              </div>

              <div
                id="line-official"
                className="mt-6 rounded-2xl border border-[#D8E7DE] bg-[#F3F9F5] p-4"
              >
                <div className="text-xs font-semibold text-[#1F4033]">
                  官方 LINE 預約與即時詢問
                </div>
                <p className="mt-1 text-sm font-bold text-[#1F2723]">
                  官方 LINE ID：{config.contact.lineIdLabel}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <a
                    href={config.contact.lineUrl || "#line-official"}
                    target={isExternalLine ? "_blank" : undefined}
                    rel={isExternalLine ? "noopener noreferrer" : undefined}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#06B850] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#059E45]"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    加入官方 LINE
                  </a>
                  <a
                    href={telHref}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#C5DBD0] bg-white px-4 py-2 text-xs font-semibold text-[#244538] transition hover:bg-[#E9F1ED]"
                  >
                    <Phone className="h-3.5 w-3.5" />
                    {config.contact.phone}
                  </a>
                </div>
              </div>
            </div>

            {/* Registration Rules Card */}
            <div className="rounded-3xl border border-[#E6DFD3] bg-white p-6 shadow-xs lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-serif-tc text-xl font-bold text-[#1F2723]">
                  掛號與看診規則說明
                </h3>
                <span className="rounded-full bg-[#244538] px-3 py-1 text-xs font-semibold text-white">
                  無名額上限・預約優先
                </span>
              </div>

              <ul className="mt-4 space-y-3 text-sm leading-relaxed text-[#4E5953] sm:text-base">
                <li className="flex items-start gap-2.5">
                  <span className="mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#E9F1ED] text-xs font-bold text-[#244538]">
                    1
                  </span>
                  <span>
                    <strong className="text-[#1F2723]">無名額上限</strong>，採
                    <strong className="text-[#1F2723]">
                      「1、2 號現場掛號，3、4 號預約掛號，5、6 號現場掛號」
                    </strong>
                    以此類推。
                  </span>
                </li>
                <li className="rounded-2xl border border-[#EACCB8] bg-[#FBF0E8] px-4 py-3 text-sm font-bold leading-relaxed text-[#8A4725] sm:text-[15px]">
                  ★看診順序將以預約者優先，預約過號僅須等 2 至 3 位，請多加利用預約制度，以節省候診時間★
                </li>
              </ul>

              {/* Visual Number Sequence Illustration */}
              <div className="mt-5 rounded-2xl border border-[#EFEAE0] bg-[#FAF7F2] p-4 sm:p-5">
                <div className="mb-3 flex items-center justify-between text-xs font-semibold text-[#5F6A64]">
                  <span>看診叫號順序示意（1～10 號，以此類推）</span>
                  <div className="flex items-center gap-3">
                    <span className="inline-flex items-center gap-1">
                      <span className="h-2.5 w-2.5 rounded-full bg-[#A85D38]" />
                      現場掛號
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="h-2.5 w-2.5 rounded-full bg-[#244538]" />
                      預約掛號
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-5 gap-2 sm:grid-cols-10">
                  {REGISTRATION_SEQUENCE.map((item) => {
                    const isWalkIn = item.type === "現場";
                    return (
                      <div
                        key={item.num}
                        className={`flex flex-col items-center rounded-xl border py-2.5 text-center ${
                          isWalkIn
                            ? "border-[#EACCB8] bg-[#FBF0E8] text-[#8A4725]"
                            : "border-[#C5DBD0] bg-[#E9F1ED] text-[#1F4033]"
                        }`}
                      >
                        <span className="text-base font-bold leading-none">
                          {item.num}
                        </span>
                        <span className="mt-1 text-[11px] font-semibold">
                          {item.type}
                        </span>
                      </div>
                    );
                  })}
                </div>
                <p className="mt-3 text-xs text-[#6B756F]">
                  ※ 11、12 號為預約掛號，13、14 號為現場掛號，依此循環不設名額上限。
                </p>
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E6DFD3] bg-[#FCFBF9] p-4">
                <div>
                  <div className="text-sm font-bold text-[#1F2723]">
                    立即線上預約，節省現場候診時間
                  </div>
                  <div className="mt-0.5 text-xs text-[#6B756F]">
                    點擊將另開新分頁前往惠生中醫線上預約掛號系統
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <a
                    href={config.contact.bookingUrl || "#booking"}
                    target={isExternalBooking ? "_blank" : undefined}
                    rel={isExternalBooking ? "noopener noreferrer" : undefined}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#244538] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1B352B]"
                  >
                    <CalendarCheck className="h-4 w-4" />
                    線上預約掛號
                    {isExternalBooking && <ExternalLink className="h-4 w-4 opacity-85" />}
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Physicians Section */}
      <section id="doctors" className="scroll-mt-24 py-14 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#D9CFC0] bg-white px-3.5 py-1 text-xs font-medium text-[#244538]">
              <Stethoscope className="h-3.5 w-3.5" />
              醫療團隊
            </div>
            <h2 className="font-serif-tc mt-3 text-2xl font-bold text-[#1F2723] sm:text-3xl">
              駐診醫師介紹
            </h2>
          </div>

          <div className="mt-8 grid gap-6 md:grid-cols-2">
            {config.doctors.map((doc) => {
              const isSage = doc.accent === "sage";
              return (
                <div
                  key={doc.id}
                  className="rounded-3xl border border-[#E6DFD3] bg-white p-6 shadow-xs sm:p-7"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <span
                        className={`inline-block rounded-full px-3 py-1 text-xs font-semibold text-white ${
                          isSage ? "bg-[#244538]" : "bg-[#A85D38]"
                        }`}
                      >
                        {doc.title}
                      </span>
                      <h3 className="font-serif-tc mt-3 text-2xl font-bold text-[#1F2723]">
                        {doc.name}
                      </h3>
                    </div>
                    <div
                      className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl font-serif-tc text-lg font-bold ${
                        isSage
                          ? "bg-[#E9F1ED] text-[#244538]"
                          : "bg-[#FBF0E8] text-[#A85D38]"
                      }`}
                    >
                      {doc.name.slice(0, 1)}
                    </div>
                  </div>
                  <div className="mt-4 border-t border-[#EFEAE0] pt-4 text-sm leading-relaxed text-[#4E5953]">
                    <div className="font-semibold text-[#1F2723]">主治項目</div>
                    <p className="mt-1">{doc.specialty}</p>
                    <p className="mt-3 rounded-xl bg-[#FAF7F2] px-3.5 py-2.5 text-xs text-[#5F6A64]">
                      {doc.note}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 6. Traffic, Parking & Embedded Google Map (#location) */}
      <section
        id="location"
        className="scroll-mt-24 border-t border-[#E6DFD3] bg-[#F4EFE6]/70 py-14 sm:py-20"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#D9CFC0] bg-white px-3.5 py-1 text-xs font-medium text-[#244538]">
              <MapPin className="h-3.5 w-3.5" />
              診所交通與停車
            </div>
            <h2 className="font-serif-tc mt-3 text-2xl font-bold text-[#1F2723] sm:text-3xl">
              交通指引與周邊停車資訊
            </h2>
          </div>

          <div className="mt-8 grid gap-6 lg:grid-cols-12">
            {/* Address + Parking Details */}
            <div className="space-y-5 lg:col-span-5">
              <div className="rounded-3xl border border-[#E6DFD3] bg-white p-6 shadow-xs">
                <div className="flex items-start gap-3">
                  <div className="rounded-xl bg-[#E9F1ED] p-2.5 text-[#244538]">
                    <MapPin className="h-5 w-5" />
                  </div>
                  <div className="flex-1">
                    <div className="text-xs font-semibold text-[#76807A]">
                      診所地址
                    </div>
                    <div className="mt-1 text-base font-bold text-[#1F2723]">
                      {config.contact.address}
                    </div>
                    {config.contact.addressNote && (
                      <p className="mt-1.5 text-xs leading-relaxed text-[#5F6A64]">
                        {config.contact.addressNote}
                      </p>
                    )}
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  <a
                    href={mapExternalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#244538] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#1B352B]"
                  >
                    <Navigation className="h-3.5 w-3.5" />
                    開啟 Google 地圖導航
                  </a>
                  <button
                    type="button"
                    onClick={handleCopyAddress}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#DFD7C9] bg-[#FAF7F2] px-4 py-2 text-xs font-semibold text-[#4E5953] transition hover:bg-[#F0E9DC]"
                  >
                    {copiedAddr ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#244538]" />
                        已複製地址
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        複製地址
                      </>
                    )}
                  </button>
                </div>

                {/* Contact Phone & Official LINE ID */}
                <div className="mt-4 space-y-2 border-t border-[#EFEAE0] pt-4 text-xs text-[#4E5953]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#76807A]">
                      診所電話
                    </span>
                    <a
                      href={telHref}
                      className="font-mono text-sm font-bold text-[#1F2723] hover:text-[#244538]"
                    >
                      {config.contact.phone}
                    </a>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#76807A]">
                      官方 LINE ID
                    </span>
                    <a
                      href={config.contact.lineUrl || "#line-official"}
                      target={isExternalLine ? "_blank" : undefined}
                      rel={isExternalLine ? "noopener noreferrer" : undefined}
                      className="inline-flex items-center gap-1 font-mono text-sm font-bold text-[#059E45] hover:underline"
                    >
                      {config.contact.lineIdLabel}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>
              </div>

              <div className="rounded-3xl border border-[#E6DFD3] bg-white p-6 shadow-xs">
                <div className="flex items-center gap-2 text-base font-bold text-[#1F2723]">
                  <Car className="h-5 w-5 text-[#A85D38]" />
                  周邊停車資訊
                </div>

                <div className="mt-4 space-y-3">
                  {config.contact.parkingSpots.map((spot, idx) => (
                    <div
                      key={`${spot.name}-${idx}`}
                      className="rounded-2xl border border-[#EFEAE0] bg-[#FAF7F2] p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-[#1F2723]">
                          {spot.name}
                        </span>
                        <span className="shrink-0 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#244538]">
                          {spot.distance}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-[#5F6A64]">
                        {spot.detail}
                      </p>
                    </div>
                  ))}
                </div>

                {config.contact.parkingNote && (
                  <p className="mt-4 text-xs leading-relaxed text-[#76807A]">
                    {config.contact.parkingNote}
                  </p>
                )}
              </div>
            </div>

            {/* Embedded Google Map */}
            <div className="overflow-hidden rounded-3xl border border-[#E6DFD3] bg-white shadow-xs lg:col-span-7">
              <iframe
                title="惠生中醫診所 Google 地圖"
                src={mapEmbedUrl}
                className="h-[380px] w-full border-0 lg:h-full lg:min-h-[480px]"
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                allowFullScreen
              />
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[#E6DFD3] bg-[#1F2723] py-10 text-[#D7DDD9]">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-4 sm:flex-row sm:items-center sm:px-6">
          <div>
            <div className="font-serif-tc text-lg font-bold tracking-wider text-white">
              {config.contact.clinicName}
            </div>
            <p className="mt-1 text-xs text-[#A9B3AD]">
              {config.contact.address} ｜ 電話：{config.contact.phone} ｜ 官方 LINE ID：{config.contact.lineIdLabel}
            </p>
            <p className="mt-2 text-[11px] text-[#838E88]">
              © {todayStr.slice(0, 4)} {config.contact.clinicName}. All rights reserved.
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs">
            <a href="#schedule" className="hover:text-white">
              返台看診表
            </a>
            <a href="#booking" className="hover:text-white">
              掛號規則
            </a>
            <a href="#location" className="hover:text-white">
              交通指引
            </a>
            <Link
              href="/admin"
              className="rounded-lg border border-white/20 px-3 py-1.5 text-white/90 transition hover:bg-white/10"
            >
              醫師後台登入
            </Link>
          </div>
        </div>
      </footer>

      {/* Mobile Sticky Bottom Quick Action Bar */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-[#E6DFD3] bg-white/95 px-3 py-2.5 shadow-lg backdrop-blur-md md:hidden">
        <div className="mx-auto grid max-w-md grid-cols-3 gap-2">
          <a
            href={config.contact.bookingUrl || "#booking"}
            target={isExternalBooking ? "_blank" : undefined}
            rel={isExternalBooking ? "noopener noreferrer" : undefined}
            className="flex items-center justify-center gap-1 rounded-xl bg-[#244538] py-2.5 text-xs font-semibold text-white"
          >
            <CalendarCheck className="h-4 w-4" />
            線上預約
          </a>
          <a
            href={config.contact.lineUrl || "#line-official"}
            target={isExternalLine ? "_blank" : undefined}
            rel={isExternalLine ? "noopener noreferrer" : undefined}
            className="flex items-center justify-center gap-1 rounded-xl bg-[#06B850] py-2.5 text-xs font-semibold text-white"
          >
            <MessageCircle className="h-4 w-4" />
            官方 LINE
          </a>
          <a
            href={telHref}
            className="flex items-center justify-center gap-1 rounded-xl border border-[#244538]/25 bg-[#FAF7F2] py-2.5 text-xs font-semibold text-[#1F2723]"
          >
            <Phone className="h-4 w-4 text-[#A85D38]" />
            撥打電話
          </a>
        </div>
      </div>
    </div>
  );
}
