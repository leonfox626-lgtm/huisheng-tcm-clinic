import type {
  ClinicConfig,
  DoctorId,
  ReturnPeriod,
  ScheduleDay,
  SlotDoctor,
} from "@/types/clinic";

interface LegacyScheduleItem {
  date?: string;
  doctorId?: DoctorId;
  slots?: {
    morning?: boolean | SlotDoctor;
    afternoon?: boolean | SlotDoctor;
    evening?: boolean | SlotDoctor;
  };
  note?: string;
}

const OFFICIAL_BOOKING_URL =
  "https://webreg.timing-pharmacy.com/MobileGO.aspx?code=3812041583";
const OFFICIAL_LINE_URL = "https://line.me/R/ti/p/@666tglnf";
const OFFICIAL_LINE_ID = "@666tglnf";
const OFFICIAL_PHONE = "03-5250905";
const OFFICIAL_ADDRESS = "新竹市北區北新街125號";

const OFFICIAL_PARKING_NOTE =
  "※ 以上兩處為鄰近平面停車場，地圖系統尚未標示名稱，建議直接導航至『惠生中醫診所』或上述地標旁停放。";
const OFFICIAL_PARKING_SPOTS = [
  {
    name: "停車場 ①（延平路一段旁）",
    distance: "步行約 1～2 分鐘",
    detail:
      "入口位於「三廠南媽媽涼麵」對面（延平路一段與延平路一段 159 巷口旁空地），步行至診所約 1～2 分鐘。",
  },
  {
    name: "停車場 ②（經國路／大鵬新城側）",
    distance: "步行約 2 分鐘",
    detail:
      "入口位於經國路上，「吾點拌食／欣園早點」對面（鄰近大鵬新城社區旁空地），過馬路步行至診所約 2 分鐘。",
  },
];

const DEFAULT_RETURN_PERIODS: ReturnPeriod[] = [
  {
    id: "period-2026-12",
    startDate: "2026-12-21",
    endDate: "2027-01-09",
    label: "12/21 – 1/9 返台看診檔期",
  },
];

function isValidDateString(s: unknown): s is string {
  return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
}

export function isDateInReturnPeriods(
  dateStr: string,
  periods: ReturnPeriod[],
): boolean {
  return periods.some((p) => dateStr >= p.startDate && dateStr <= p.endDate);
}

function normalizeSlotValue(
  value: boolean | SlotDoctor | undefined,
  legacyDoctorId?: DoctorId,
): SlotDoctor {
  if (value === "lin" || value === "yu") return value;
  if (value === true) return legacyDoctorId === "yu" ? "yu" : "lin";
  return null;
}

/**
 * Normalizes periods and schedules, automatically removing any dates outside
 * configured returnPeriods (dates outside returnPeriods are always 休診).
 */
export function normalizeClinicConfigData(raw: ClinicConfig): ClinicConfig {
  const rawPeriods = Array.isArray(raw.returnPeriods)
    ? raw.returnPeriods
    : DEFAULT_RETURN_PERIODS;

  const validPeriods: ReturnPeriod[] = rawPeriods
    .filter(
      (p) =>
        p &&
        isValidDateString(p.startDate) &&
        isValidDateString(p.endDate) &&
        p.startDate <= p.endDate,
    )
    .map((p, idx) => ({
      id: p.id || `period-${idx + 1}`,
      startDate: p.startDate,
      endDate: p.endDate,
      label: p.label?.trim() || undefined,
    }))
    .sort((a, b) => a.startDate.localeCompare(b.startDate));

  const dedupedByDate = new Map<string, ScheduleDay>();

  for (const item of (raw.schedules ?? []) as LegacyScheduleItem[]) {
    if (!isValidDateString(item?.date)) continue;
    if (
      validPeriods.length > 0 &&
      !isDateInReturnPeriods(item.date, validPeriods)
    ) {
      continue;
    }

    const morning = normalizeSlotValue(item.slots?.morning, item.doctorId);
    const afternoon = normalizeSlotValue(item.slots?.afternoon, item.doctorId);
    const evening = normalizeSlotValue(item.slots?.evening, item.doctorId);

    if (!morning && !afternoon && !evening) continue;

    const cleanNote =
      item.note?.trim() === "週六僅早、午診" ? undefined : item.note?.trim() || undefined;

    dedupedByDate.set(item.date, {
      date: item.date,
      slots: { morning, afternoon, evening },
      note: cleanNote,
    });
  }

  const sortedSchedules = Array.from(dedupedByDate.values()).sort((a, b) =>
    a.date.localeCompare(b.date),
  );

  const doctors = Array.isArray(raw.doctors)
    ? raw.doctors.map((doc) => ({
        ...doc,
        specialty: doc.specialty
          .replace(/、?傷科針灸/g, "")
          .replace(/筋骨酸痛針灸、?/g, "")
          .replace(/、?針灸/g, "")
          .replace(/^、|、$/g, ""),
      }))
    : raw.doctors;

  const hasLegacyParking =
    Array.isArray(raw.contact?.parkingSpots) &&
    raw.contact.parkingSpots.some(
      (s) =>
        s?.name?.includes("府後地下停車場") ||
        s?.name?.includes("北大路公有") ||
        s?.detail?.includes("六扇門"),
    );

  const hasLegacyAddress =
    !raw.contact?.address || raw.contact.address.includes("詳細門牌");

  const contact = raw.contact
    ? {
        ...raw.contact,
        bookingUrl:
          !raw.contact.bookingUrl || raw.contact.bookingUrl === "#booking"
            ? OFFICIAL_BOOKING_URL
            : raw.contact.bookingUrl,
        lineUrl:
          !raw.contact.lineUrl || raw.contact.lineUrl === "#line-official"
            ? OFFICIAL_LINE_URL
            : raw.contact.lineUrl,
        lineIdLabel:
          !raw.contact.lineIdLabel ||
          raw.contact.lineIdLabel.includes("@huisheng-tcm")
            ? OFFICIAL_LINE_ID
            : raw.contact.lineIdLabel,
        phone:
          !raw.contact.phone || raw.contact.phone === "03-521-8888"
            ? OFFICIAL_PHONE
            : raw.contact.phone,
        address: hasLegacyAddress ? OFFICIAL_ADDRESS : raw.contact.address,
        mapQuery:
          !raw.contact.mapQuery || raw.contact.mapQuery === "新竹市北區"
            ? OFFICIAL_ADDRESS
            : raw.contact.mapQuery,
        parkingSpots: hasLegacyParking
          ? OFFICIAL_PARKING_SPOTS
          : raw.contact.parkingSpots,
        parkingNote: hasLegacyParking
          ? OFFICIAL_PARKING_NOTE
          : raw.contact.parkingNote,
      }
    : raw.contact;

  return {
    ...raw,
    doctors,
    returnPeriods: validPeriods,
    contact,
    schedules: sortedSchedules,
    updatedAt: raw.updatedAt || new Date().toISOString(),
  };
}
