import fs from "node:fs/promises";
import path from "node:path";
import defaultConfigJson from "@/data/clinic-config.json";
import { normalizeClinicConfigData } from "@/lib/normalize-config";
import type { ClinicConfig } from "@/types/clinic";

const REPO_CONFIG_PATH = path.join(
  process.cwd(),
  "src",
  "data",
  "clinic-config.json",
);
const TMP_CONFIG_PATH = "/tmp/huisheng-clinic-config.json";

export function getDefaultClinicConfig(): ClinicConfig {
  return normalizeClinicConfigData(
    structuredClone(defaultConfigJson as ClinicConfig),
  );
}

export function normalizeClinicConfig(raw: ClinicConfig): ClinicConfig {
  return normalizeClinicConfigData(raw);
}

export async function readServerClinicConfig(): Promise<{
  config: ClinicConfig;
  source: "github" | "local-file" | "tmp" | "bundled";
}> {
  let tmpConfig: ClinicConfig | null = null;
  try {
    const tmpRaw = await fs.readFile(TMP_CONFIG_PATH, "utf-8");
    const parsed = JSON.parse(tmpRaw) as ClinicConfig;
    tmpConfig = normalizeClinicConfig(parsed);
  } catch {
    // Not present
  }

  // 1. Live GitHub persistence (single source of truth on Vercel across all devices & deploys)
  const ghToken = process.env.GITHUB_TOKEN;
  const ghRepo = process.env.GITHUB_REPO;
  if (ghToken && ghRepo) {
    try {
      const apiUrl = `https://api.github.com/repos/${ghRepo}/contents/src/data/clinic-config.json`;
      const res = await fetch(apiUrl, {
        headers: {
          Authorization: `Bearer ${ghToken}`,
          Accept: "application/vnd.github.raw+json",
          "X-GitHub-Api-Version": "2022-11-28",
        },
        cache: "no-store",
      });
      if (res.ok) {
        const rawText = await res.text();
        const parsed = JSON.parse(rawText) as ClinicConfig;
        const ghConfig = normalizeClinicConfig(parsed);
        if (
          tmpConfig &&
          Date.parse(tmpConfig.updatedAt || "0") >
            Date.parse(ghConfig.updatedAt || "0")
        ) {
          return { config: tmpConfig, source: "tmp" };
        }
        try {
          await fs.writeFile(
            TMP_CONFIG_PATH,
            JSON.stringify(ghConfig, null, 2) + "\n",
            "utf-8",
          );
        } catch {
          // ignore
        }
        return { config: ghConfig, source: "github" };
      }
    } catch {
      // Fall through to tmp / local file
    }
  }

  // 2. Ephemeral /tmp cache fallback
  if (tmpConfig) {
    return { config: tmpConfig, source: "tmp" };
  }

  // 3. Try reading local project file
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
  const ghRepo = process.env.GITHUB_REPO;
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
          message: "已永久儲存至雲端！所有手機與電腦訪客立即同步生效。",
          config: normalized,
        };
      }
    } catch {
      // Fall through to local/tmp persistence
    }
  }

  // 2. Local filesystem write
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

  // 3. Vercel serverless zero-config fallback
  try {
    await fs.writeFile(TMP_CONFIG_PATH, jsonText, "utf-8");
  } catch {
    // ignore
  }

  return {
    ok: true,
    mode: "serverless-temp",
    message:
      "已立即儲存並套用至預覽！若需讓所有訪客永久同步，可使用「4. 同步與備份」匯出設定檔 JSON 更新至 GitHub。",
    config: normalized,
  };
}

export function verifyAdminPassword(password: string | null | undefined): boolean {
  const expected = process.env.ADMIN_PASSWORD || "8888";
  return typeof password === "string" && password.trim() === expected;
}
