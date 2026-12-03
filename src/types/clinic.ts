export type DoctorId = "lin" | "yu";
export type SlotDoctor = DoctorId | null;

export interface DoctorSpecialtyGroup {
  department: string;
  items: string;
}

export interface DoctorProfile {
  id: DoctorId;
  name: string;
  title: string;
  specialty: string;
  credentials?: string[];
  specialtyGroups?: DoctorSpecialtyGroup[];
  note: string;
  accent: "sage" | "amber";
}

export interface SlotAssignments {
  morning: SlotDoctor;
  afternoon: SlotDoctor;
  evening: SlotDoctor;
}

export interface ScheduleDay {
  date: string; // YYYY-MM-DD
  slots: SlotAssignments;
  note?: string;
}

export interface ReturnPeriod {
  id: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  label?: string;
}

export type AnnouncementSeverity = "urgent" | "holiday" | "info";

export interface AnnouncementConfig {
  enabled: boolean;
  severity: AnnouncementSeverity;
  title: string;
  message: string;
  updatedAt: string;
}

export interface ParkingSpot {
  name: string;
  distance: string;
  detail: string;
}

export interface ClinicContact {
  clinicName: string;
  subtitle: string;
  bookingUrl: string;
  lineUrl?: string;
  lineIdLabel?: string;
  phone: string;
  address: string;
  addressNote: string;
  mapQuery: string;
  parkingNote: string;
  parkingSpots: ParkingSpot[];
}

export interface ClinicConfig {
  announcement: AnnouncementConfig;
  doctors: DoctorProfile[];
  returnPeriods: ReturnPeriod[];
  schedules: ScheduleDay[];
  contact: ClinicContact;
  updatedAt: string;
}

export const SESSION_TIMES = [
  { key: "morning" as const, label: "早診", time: "09:00 - 12:00" },
  { key: "afternoon" as const, label: "午診", time: "14:30 - 17:30" },
  { key: "evening" as const, label: "晚診", time: "18:00 - 20:30" },
];

export type SessionKey = (typeof SESSION_TIMES)[number]["key"];
