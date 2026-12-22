import type {
  ClinicConfig,
  DoctorId,
  DoctorSpecialtyGroup,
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
const OFFICIAL_LINE_URL = "https://line.me/R/ti/p/@356roshr";
const OFFICIAL_LINE_ID = "@356roshr";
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

const OFFICIAL_DOCTOR_PROFILES: Record<
  DoctorId,
  {
    title: string;
    specialty: string;
    credentials: string[];
    specialtyGroups: DoctorSpecialtyGroup[];
    note: string;
  }
> = {
  lin: {
    title: "院長・海外定期返台駐診",
    specialty: "感冒過敏與呼吸調理、身心情緒睡眠與慢性內科、男科腸胃減重與體質調理",
    credentials: [
      "中山醫學大學復健醫學系",
      "中國醫藥大學後中醫學系",
      "無相氣學研習中心助教",
      "前中國附設醫院中醫部",
      "前秀傳紀念醫院中醫部",
      "芳瑞中醫診所主治醫師",
    ],
    specialtyGroups: [
      {
        department: "感冒過敏與呼吸調理",
        items:
          "流行性感冒、發燒、久咳不癒、氣喘、鼻過敏、過敏體質改善、免疫力下降",
      },
      {
        department: "身心情緒、睡眠與慢性內科",
        items:
          "失眠困擾、情志不順、自律神經失調、偏頭痛、動暈症、心律不整、高血壓、高血脂、高血糖、痛風、倦怠疲勞",
      },
      {
        department: "男科、腸胃減重與體質調理",
        items:
          "攝護腺肥大、頻尿夜尿、性功能調理、胃酸逆流、胃腸脹氣、潰瘍、便秘腹瀉、痔瘡、健康減重、皮膚病、兒童成長發育、筋骨痠痛",
      },
    ],
    note: "每月定期返台駐診，實際早／午／晚診時段依上方返台看診期間公告。",
  },
  yu: {
    title: "主治醫師・海外定期返台駐診",
    specialty: "感冒過敏與內兒科、婦產科與孕產調養、肝膽腸胃與代謝保養",
    credentials: [
      "中國醫藥大學後中醫學系",
      "無相氣學研習中心助教",
      "中國附設醫院中醫師",
      "秀傳紀念醫院中醫師",
      "其玉中醫診所主治醫師",
    ],
    specialtyGroups: [
      {
        department: "感冒過敏與內兒科",
        items:
          "感冒、咳嗽、氣喘、過敏性鼻炎、兒童發育遲緩、體質調理、青春痘與皮膚問題、頭痛、失眠、自律神經失調",
      },
      {
        department: "婦產科與孕產調養",
        items: "月經失調、經痛、白帶、更年期障礙、不孕症調理、安胎、產後坐月子調養",
      },
      {
        department: "肝膽腸胃與代謝保養",
        items:
          "胃食道逆流、消化道潰瘍、腸胃不適、便秘腹瀉、急慢性肝炎調理、腎臟疾病、心血管保養、健康減重與營養諮詢",
      },
    ],
    note: "每月定期返台駐診，實際早／午／晚診時段依上方返台看診期間公告。",
  },
};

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
    ? raw.doctors.map((doc) => {
        const official = OFFICIAL_DOCTOR_PROFILES[doc.id];
        const hasLegacySpecialtyGroups =
          Array.isArray(doc.specialtyGroups) &&
          doc.specialtyGroups.some(
            (g) =>
              g.department === "骨傷科" ||
              g.department === "內婦兒科" ||
              g.department === "肝膽腸胃科",
          );
        const needsProfileUpgrade =
          Boolean(official) &&
          (!Array.isArray(doc.credentials) ||
            doc.credentials.length === 0 ||
            !Array.isArray(doc.specialtyGroups) ||
            doc.specialtyGroups.length === 0 ||
            hasLegacySpecialtyGroups);

        const cleanSpecialty = (
          needsProfileUpgrade && official ? official.specialty : doc.specialty
        )
          .replace(/、?傷科針灸/g, "")
          .replace(/筋骨酸痛針灸、?/g, "")
          .replace(/、?針灸/g, "")
          .replace(/^、|、$/g, "");

        return {
          ...doc,
          title:
            needsProfileUpgrade && official ? official.title : doc.title,
          specialty: cleanSpecialty,
          credentials:
            needsProfileUpgrade && official
              ? official.credentials
              : doc.credentials,
          specialtyGroups:
            needsProfileUpgrade && official
              ? official.specialtyGroups
              : doc.specialtyGroups,
          note: needsProfileUpgrade && official ? official.note : doc.note,
        };
      })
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

  const announcement = raw.announcement
    ? {
        ...raw.announcement,
        message: raw.announcement.message.replace(/@666tglnf/g, OFFICIAL_LINE_ID),
      }
    : raw.announcement;

  const rawLineUrl = raw.contact?.lineUrl?.trim() || "";
  const rawLineId = raw.contact?.lineIdLabel?.trim() || "";
  const hasLegacyLine =
    !rawLineUrl ||
    rawLineUrl === "#line-official" ||
    rawLineUrl.includes("666tglnf") ||
    rawLineId.includes("666tglnf") ||
    rawLineId.includes("@huisheng-tcm");

  const contact = raw.contact
    ? {
        ...raw.contact,
        bookingUrl:
          !raw.contact.bookingUrl || raw.contact.bookingUrl === "#booking"
            ? OFFICIAL_BOOKING_URL
            : raw.contact.bookingUrl,
        lineUrl: hasLegacyLine ? OFFICIAL_LINE_URL : rawLineUrl,
        lineIdLabel: hasLegacyLine ? OFFICIAL_LINE_ID : rawLineId || OFFICIAL_LINE_ID,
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
    announcement,
    doctors,
    returnPeriods: validPeriods,
    contact,
    schedules: sortedSchedules,
    updatedAt: raw.updatedAt || new Date().toISOString(),
  };
}
