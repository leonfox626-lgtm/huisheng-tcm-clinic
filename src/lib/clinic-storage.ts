import fs from "node:fs/promises";
import path from "node:path";
import defaultConfigJson from "@/data/clinic-config.json";
import type { ClinicConfig, ScheduleDay } from "@/types/clinic";

const REPO_CONFIG_PATH = path.join(
  process.cwd(),
  "src",
  "data",
  "clinic-config.json",
);
const TMP_CONFIG_PATH = "/tmp/huisheng-clinic-config.json";

export function getDefaultClinicConfig(): ClinicConfig {
  return structuredClone(defaultConfigJson as ClinicConfig);
}

export function normalizeClinicConfig(raw: ClinicConfig): ClinicConfig {
  const dedupedByDate = new Map<string, ScheduleDay>();
  for (const item of raw.schedules ?? []) {
    if (!item?.date || !/^\d{4}-\d{2}-\d{2}$/.test(item.date)) continue;
    const hasAnySlot =
      Boolean(item.slots?.morning) ||
      Boolean(item.slots?.afternoon) ||
      Boolean(item.slots?.evening);
    if (!hasAnySlot) continue;
    dedupedByDate.set(item.date, {
      date: item.date,
      doctorId: item.doctorId === "yu" ? "yu" : "lin",
      slots: {
        morning: Boolean(item.slots.morning),
        afternoon: Boolean(item.slots.afternoon),
        evening: Boolean(item.slots.evening),
      },
      note: item.note?.trim() || undefined,
    });
  }

  const sortedSchedules = Array.from(dedupedByDate.values()).sort((a, b) =>
    a.date.localeCompare(b.date),
  );

  return {
    ...raw,
    schedules: sortedSchedules,
    updatedAt: raw.updatedAt || new Date().toISOString(),
  };
}

export async function readServerClinicConfig(): Promise<{
  config: ClinicConfig;
  source: "github" | "local-file" | "tmp" | "bundled";
}> {
  // 1. Check ephemeral /tmp cache on serverless platforms
  try {
    const tmpRaw = await fs.readFile(TMP_CONFIG_PATH, "utf-8");
    const parsed = JSON.parse(tmpRaw) as ClinicConfig;
    return { config: normalizeClinicConfig(parsed), source: "tmp" };
  } catch {
    // Not present
  }

  // 2. Try reading local project file (picks up local dev edits without rebuild)
  try {
    const fileRaw = await fs.readFile(REPO_CONFIG_PATH, "utf-8");
    const parsed = JSON.parse(fileRaw) as ClinicConfig;
    return { config: normalizeClinicConfig(parsed), source: "local-file" };
  } catch {
    return { config: getDefaultClinicConfig(), source: "bundled" };
  }
}

export interface SaveResult {
  ok: boolean;
  mode: "github" | "local-file" | "serverless-temp";
  message: string;
  config: ClinicConfig;
}

export async function saveServerClinicConfig(
  incoming: ClinicConfig,
): Promise<SaveResult> {
  const normalized = normalizeClinicConfig({
    ...incoming,
    updatedAt: new Date().toISOString(),
  });
  const jsonText = JSON.stringify(normalized, null, 2) + "\n";

  // 1. Optional GitHub auto-commit persistence (when GITHUB_TOKEN + GITHUB_REPO are set on Vercel)
  const ghToken = process.env.GITHUB_TOKEN;
  const ghRepo = process.env.GITHUB_REPO; // e.g. "leonfox626-lgtm/huisheng-tcm-clinic"
  if (ghToken && ghRepo) {
    try {
      const apiUrl = `https://api.github.com/repos/${ghRepo}/contents/src/data/clinic-config.json`;
      const headers = {
        Authorization: `Bearer ${ghToken}`,
        Accept: "application/vnd.github+json",
        "Content-Type": "application/json",
      };
      const existingRes = await fetch(apiUrl, { headers, cache: "no-store" });
      let sha: string | undefined;
      if (existingRes.ok) {
        const existingJson = (await existingRes.json()) as { sha?: string };
        sha = existingJson.sha;
      }
      const putRes = await fetch(apiUrl, {
        method: "PUT",
        headers,
        body: JSON.stringify({
          message: `chore(clinic): update clinic schedule/config (${new Date().toISOString()})`,
          content: Buffer.from(jsonText, "utf-8").toString("base64"),
          sha,
        }),
      });
      if (putRes.ok) {
        try {
          await fs.writeFile(TMP_CONFIG_PATH, jsonText, "utf-8");
        } catch {
          // ignore
        }
        return {
          ok: true,
          mode: "github",
          message: "已同步更新至 GitHub，網站將自動重新部署並永久生效。",
          config: normalized,
        };
      }
    } catch {
      // Fall through to local/tmp persistence
    }
  }

  // 2. Local filesystem write (works in local dev or writable hosts)
  if (process.env.NODE_ENV !== "production" || !process.env.VERCEL) {
    try {
      await fs.writeFile(REPO_CONFIG_PATH, jsonText, "utf-8");
      return {
        ok: true,
        mode: "local-file",
        message: "已儲存至專案設定檔（src/data/clinic-config.json）。",
        config: normalized,
      };
    } catch {
      // Fall through to /tmp
    }
  }

  // 3. Vercel serverless zero-config fallback (/tmp + browser localStorage + JSON export)
  try {
    await fs.writeFile(TMP_CONFIG_PATH, jsonText, "utf-8");
  } catch {
    // Even if /tmp unavailable, client localStorage persists cleanly
  }

  return {
    ok: true,
    mode: "serverless-temp",
    message:
      "已立即儲存並套用至預覽！若需讓所有訪客永久同步，可使用下方「匯出設定檔 JSON」更新至 GitHub，或於 Vercel 設定 GITHUB_TOKEN 自動同步。",
    config: normalized,
  };
}

export function verifyAdminPassword(password: string | null | undefined): boolean {
  const expected = process.env.ADMIN_PASSWORD || "8888";
  return typeof password === "string" && password.trim() === expected;
}
