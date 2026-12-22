"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import {
  AlertTriangle,
  ArrowRight,
  CalendarCheck,
  Car,
  Check,
  Clock,
  Copy,
  ExternalLink,
  GraduationCap,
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
  const lineUrl = config.contact.lineUrl?.trim() || "https://line.me/R/ti/p/@356roshr";
  const lineIdLabel = config.contact.lineIdLabel?.trim() || "@356roshr";
  const isExternalLine = /^https?:\/\//i.test(lineUrl);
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
          className={`relative z-50 border-b border-black/10 ${announcementTone}`}
        >
          <div className="mx-auto flex max-w-7xl items-start gap-3 px-4 py-3 sm:items-center sm:px-6">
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
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3.5 py-3 sm:px-6 sm:py-3.5">
          <a href="#" className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <Image
              src="/huisheng-logo.png"
              alt="惠生中醫診所經典標誌"
              width={48}
              height={59}
              priority
              className="h-10 w-auto shrink-0 object-contain sm:h-12"
            />
            <div className="min-w-0">
              <div className="font-serif-tc whitespace-nowrap text-base font-bold tracking-wider text-[#1F2723] sm:text-xl">
                {config.contact.clinicName}
              </div>
              <div className="hidden text-[11px] tracking-wide text-[#66716B] sm:block">
                HUI-SHENG Chinese Medicine Clinic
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

          <div className="flex shrink-0 items-center gap-2">
            <a
              href={config.contact.bookingUrl || "#booking"}
              target={isExternalBooking ? "_blank" : undefined}
              rel={isExternalBooking ? "noopener noreferrer" : undefined}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#244538] px-3 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#1B352B] sm:px-4 sm:text-sm"
            >
              <CalendarCheck className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
              線上預約掛號
            </a>
          </div>
        </div>
      </header>

      {/* 2. Hero Section + Prominent One-Click Action Buttons */}
      <section className="bg-herbal-paper relative overflow-hidden border-b border-[#E6DFD3]">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-12 lg:items-center lg:py-20">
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
              惠生中醫診所由<strong>林胡弘醫師</strong>與<strong>余佳學醫師</strong>每月定期返台親診。無掛號名額上限，採預約優先制（現場掛號排於預約號碼之後），讓每位前來的朋友都能安心節省候診時間。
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
                href={lineUrl}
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
                  <strong>{lineIdLabel}</strong> 接收最新開診通知，或致電診所{" "}
                  <strong>{config.contact.phone}</strong> 洽詢。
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
                無名額上限・採預約優先制，現場號排於預約號之後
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
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="max-w-3xl">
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
                  官方 LINE 即時查詢診表與開診通知
                </div>
                <p className="mt-1 text-sm font-bold text-[#1F2723]">
                  官方 LINE ID：<span className="font-mono">{lineIdLabel}</span>
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <a
                    href={lineUrl}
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
                  預約優先制・無名額上限
                </span>
              </div>

              <ul className="mt-4 space-y-3 text-sm leading-relaxed text-[#4E5953] sm:text-base">
                <li className="flex items-start gap-2.5">
                  <span className="mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#E9F1ED] text-xs font-bold text-[#244538]">
                    1
                  </span>
                  <span>
                    本診所採<strong className="text-[#1F2723]">預約優先制</strong>
                    （無名額上限），<strong className="text-[#1F2723]">現場掛號號碼統一排在預約號碼之後</strong>。
                  </span>
                </li>
                <li className="rounded-2xl border border-[#EACCB8] bg-[#FBF0E8] px-4 py-3 text-sm font-bold leading-relaxed text-[#8A4725] sm:text-[15px]">
                  ★看診順序將以預約者優先，預約過號僅須等 2 至 3 位，請多加利用預約制度，以節省候診時間★
                </li>
              </ul>

              {/* Visual Queue Order Illustration */}
              <div className="mt-5 rounded-2xl border border-[#EFEAE0] bg-[#FAF7F2] p-4 sm:p-5">
                <div className="mb-3 text-xs font-semibold text-[#5F6A64]">
                  看診叫號順序示意
                </div>

                <div className="flex flex-col items-stretch gap-2.5 sm:flex-row sm:items-center">
                  <div className="flex-1 rounded-2xl border border-[#C5DBD0] bg-[#E9F1ED] p-3.5 text-[#1F4033]">
                    <div className="text-xs font-semibold opacity-80">
                      第一順位（優先看診）
                    </div>
                    <div className="mt-1 text-base font-bold">
                      線上／電話預約號碼
                    </div>
                    <p className="mt-1 text-xs opacity-90">
                      依預約號碼順序優先看診，若過號僅須等 2 至 3 位
                    </p>
                  </div>

                  <div className="flex items-center justify-center text-[#8B948E]">
                    <ArrowRight className="h-5 w-5 rotate-90 sm:rotate-0" />
                  </div>

                  <div className="flex-1 rounded-2xl border border-[#EACCB8] bg-[#FBF0E8] p-3.5 text-[#8A4725]">
                    <div className="text-xs font-semibold opacity-80">
                      第二順位（接續看診）
                    </div>
                    <div className="mt-1 text-base font-bold">
                      現場掛號號碼
                    </div>
                    <p className="mt-1 text-xs opacity-90">
                      統一排於當診預約號碼之後依序叫號，無名額上限
                    </p>
                  </div>
                </div>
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
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#D9CFC0] bg-white px-3.5 py-1 text-xs font-medium text-[#244538]">
              <Stethoscope className="h-3.5 w-3.5" />
              醫療團隊
            </div>
            <h2 className="font-serif-tc mt-3 text-2xl font-bold text-[#1F2723] sm:text-3xl">
              駐診醫師介紹
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-[#5F6A64] sm:text-base">
              深耕中醫臨床近二十年，提供中醫全科整體調理；以下依常見就診需求整理重點項目，各類體質與不適皆歡迎預約看診。
            </p>
          </div>

          <div className="mt-8 grid gap-6 lg:grid-cols-2">
            {config.doctors.map((doc) => {
              const isSage = doc.accent === "sage";
              return (
                <div
                  key={doc.id}
                  className="flex flex-col rounded-3xl border border-[#E6DFD3] bg-white p-6 shadow-xs sm:p-7"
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
                      <h3 className="font-serif-tc mt-3 text-2xl font-bold text-[#1F2723] sm:text-[26px]">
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

                  {/* Credentials / 學經歷 */}
                  {doc.credentials && doc.credentials.length > 0 && (
                    <div className="mt-5 border-t border-[#EFEAE0] pt-5">
                      <div className="flex items-center gap-2 text-base font-bold text-[#1F2723]">
                        <GraduationCap
                          className={`h-4.5 w-4.5 shrink-0 ${
                            isSage ? "text-[#244538]" : "text-[#A85D38]"
                          }`}
                        />
                        學經歷
                      </div>
                      <ul className="mt-3 grid gap-2.5 text-base text-[#3E4843] sm:grid-cols-2">
                        {doc.credentials.map((cred) => (
                          <li
                            key={cred}
                            className="flex items-start gap-2 leading-snug"
                          >
                            <span
                              className={`mt-2 h-1.5 w-1.5 shrink-0 rounded-full ${
                                isSage ? "bg-[#244538]" : "bg-[#A85D38]"
                              }`}
                            />
                            <span>{cred}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Categorized Specialties / 主治專長 */}
                  <div className="mt-5 flex-1 border-t border-[#EFEAE0] pt-5">
                    <div className="flex items-center gap-2 text-base font-bold text-[#1F2723]">
                      <Stethoscope
                        className={`h-4.5 w-4.5 shrink-0 ${
                          isSage ? "text-[#244538]" : "text-[#A85D38]"
                        }`}
                      />
                      主治專長
                    </div>

                    {doc.specialtyGroups && doc.specialtyGroups.length > 0 ? (
                      <div className="mt-3 space-y-3.5">
                        {doc.specialtyGroups.map((group) => (
                          <div
                            key={group.department}
                            className="rounded-2xl border border-[#EFEAE0] bg-[#FAF7F2]/85 p-4 sm:p-5"
                          >
                            <div
                              className={`inline-block rounded-full px-3 py-1 text-sm font-bold ${
                                isSage
                                  ? "bg-[#E9F1ED] text-[#244538]"
                                  : "bg-[#FBF0E8] text-[#A85D38]"
                              }`}
                            >
                              {group.department}
                            </div>
                            <p className="mt-2.5 text-base leading-relaxed text-[#3E4843]">
                              {group.items}
                            </p>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-2 text-base leading-relaxed text-[#4E5953]">
                        {doc.specialty}
                      </p>
                    )}
                  </div>

                  <p className="mt-5 rounded-xl bg-[#FAF7F2] px-4 py-3 text-sm leading-relaxed text-[#5F6A64]">
                    {doc.note}
                  </p>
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
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="max-w-3xl">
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
                      href={lineUrl}
                      target={isExternalLine ? "_blank" : undefined}
                      rel={isExternalLine ? "noopener noreferrer" : undefined}
                      className="inline-flex items-center gap-1 font-mono text-sm font-bold text-[#059E45] hover:underline"
                    >
                      {lineIdLabel}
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
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 px-4 sm:flex-row sm:items-center sm:px-6">
          <div className="flex items-start gap-4">
            <div className="shrink-0 rounded-2xl bg-[#FAF7F2] px-2.5 py-2 shadow-xs">
              <Image
                src="/huisheng-logo.png"
                alt="惠生中醫診所經典標誌"
                width={38}
                height={47}
                className="h-10 w-auto object-contain"
              />
            </div>
            <div>
              <div className="font-serif-tc text-lg font-bold tracking-wider text-white">
                {config.contact.clinicName}
              </div>
              <div className="text-[11px] tracking-wide text-[#A9B3AD]">
                HUI-SHENG Chinese Medicine Clinic
              </div>
              <p className="mt-1.5 text-xs text-[#A9B3AD]">
                {config.contact.address} ｜ 電話：{config.contact.phone} ｜ 官方 LINE：{lineIdLabel}
              </p>
              <p className="mt-2 text-[11px] text-[#838E88]">
                © {todayStr.slice(0, 4)} {config.contact.clinicName}. All rights reserved.
              </p>
            </div>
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
            href={lineUrl}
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
