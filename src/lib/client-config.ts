import { normalizeClinicConfigData } from "@/lib/normalize-config";
import type { ClinicConfig } from "@/types/clinic";

export const LOCAL_STORAGE_KEY = "huisheng_tcm_clinic_config_v1";
export const ADMIN_SESSION_KEY = "huisheng_tcm_admin_pin_v1";

export function readLocalClinicConfig(): ClinicConfig | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ClinicConfig;
    if (!parsed || !parsed.contact || !Array.isArray(parsed.schedules)) {
      return null;
    }
    return normalizeClinicConfigData(parsed);
  } catch {
    return null;
  }
}

export function writeLocalClinicConfig(config: ClinicConfig): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      LOCAL_STORAGE_KEY,
      JSON.stringify(normalizeClinicConfigData(config)),
    );
  } catch {
    // ignore storage quota errors
  }
}

export function clearLocalClinicConfig(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(LOCAL_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export async function fetchLatestClinicConfig(
  fallback: ClinicConfig,
): Promise<ClinicConfig> {
  const local = readLocalClinicConfig();
  let remote: ClinicConfig = normalizeClinicConfigData(fallback);

  try {
    const res = await fetch("/api/config", { cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as { config?: ClinicConfig };
      if (data?.config) {
        remote = normalizeClinicConfigData(data.config);
      }
    }
  } catch {
    // Use fallback when offline
  }

  if (local) {
    const localTime = Date.parse(local.updatedAt || "0");
    const remoteTime = Date.parse(remote.updatedAt || "0");
    if (localTime >= remoteTime) {
      return local;
    }
  }

  return remote;
}
