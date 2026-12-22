import crypto from "node:crypto";
import fs from "node:fs/promises";

export interface TrackedLineUser {
  id: string;
  firstSeenAt: string;
  lastActiveAt: string;
  subscribed: boolean;
  explicitSubscribed: boolean;
  blocked: boolean;
  interactions: number;
}

export interface LineBroadcastLog {
  id: string;
  sentAt: string;
  filterKey: AudienceFilterKey;
  filterLabel: string;
  recipientCount: number;
  preview: string;
}

export interface LineAudienceStore {
  version: 1;
  updatedAt: string;
  users: Record<string, TrackedLineUser>;
  broadcastLogs: LineBroadcastLog[];
}

export type AudienceFilterKey =
  | "active_180d"
  | "active_90d"
  | "active_365d"
  | "explicit_subscribed"
  | "all_subscribed";

export const AUDIENCE_FILTER_LABELS: Record<AudienceFilterKey, string> = {
  active_180d: "近 180 天（半年內）有互動的活躍病友",
  active_90d: "近 90 天（3 個月內）有互動的活躍病友",
  active_365d: "近 365 天（1 年內）有互動的病友",
  explicit_subscribed: "僅限主動點選「訂閱開診通知」的病友",
  all_subscribed: "全部已追蹤且未封鎖／未退訂病友",
};

export interface AudienceSummary {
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

export interface LineUserActivityUpdate {
  userId: string;
  type: "follow" | "unfollow" | "interact" | "subscribe" | "unsubscribe";
  timestamp?: string;
}

interface EncryptedEnvelope {
  v: 1;
  alg: "aes-256-gcm";
  iv: string;
  tag: string;
  data: string;
}

const DATA_BRANCH = "line-data";
const DATA_FILE_PATH = "audience.enc.json";
const TMP_STORE_PATH = "/tmp/huisheng-line-audience.enc.json";
const INTERACTION_THROTTLE_MS = 12 * 60 * 60 * 1000; // 12 hours

function createEmptyStore(): LineAudienceStore {
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    users: {},
    broadcastLogs: [],
  };
}

function getEncryptionKey(): Buffer | null {
  const secret =
    process.env.LINE_CHANNEL_SECRET?.trim() ||
    process.env.GITHUB_TOKEN?.trim() ||
    "";
  if (!secret) return null;
  return crypto
    .createHash("sha256")
    .update(`${secret}:huisheng-line-audience-v1`, "utf8")
    .digest();
}

function encryptStore(store: LineAudienceStore, key: Buffer): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const plaintext = Buffer.from(JSON.stringify(store), "utf8");
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  const envelope: EncryptedEnvelope = {
    v: 1,
    alg: "aes-256-gcm",
    iv: iv.toString("base64"),
    tag: tag.toString("base64"),
    data: encrypted.toString("base64"),
  };
  return JSON.stringify(envelope, null, 2) + "\n";
}

function decryptStore(rawText: string, key: Buffer): LineAudienceStore {
  const env = JSON.parse(rawText) as Partial<EncryptedEnvelope>;
  if (
    env.v !== 1 ||
    env.alg !== "aes-256-gcm" ||
    !env.iv ||
    !env.tag ||
    !env.data
  ) {
    return createEmptyStore();
  }
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    key,
    Buffer.from(env.iv, "base64"),
  );
  decipher.setAuthTag(Buffer.from(env.tag, "base64"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(env.data, "base64")),
    decipher.final(),
  ]).toString("utf8");
  const parsed = JSON.parse(decrypted) as Partial<LineAudienceStore>;
  return {
    version: 1,
    updatedAt: parsed.updatedAt || new Date().toISOString(),
    users: parsed.users && typeof parsed.users === "object" ? parsed.users : {},
    broadcastLogs: Array.isArray(parsed.broadcastLogs)
      ? parsed.broadcastLogs.slice(0, 20)
      : [],
  };
}

interface GitHubLoadResult {
  store: LineAudienceStore;
  sha?: string;
  fromGitHub: boolean;
}

async function loadStoreFromGitHub(key: Buffer): Promise<GitHubLoadResult> {
  const ghToken = process.env.GITHUB_TOKEN?.trim();
  const ghRepo = process.env.GITHUB_REPO?.trim();

  if (ghToken && ghRepo) {
    try {
      const apiUrl = `https://api.github.com/repos/${ghRepo}/contents/${DATA_FILE_PATH}?ref=${encodeURIComponent(DATA_BRANCH)}`;
      const res = await fetch(apiUrl, {
        headers: {
          Authorization: `Bearer ${ghToken}`,
          Accept: "application/vnd.github+json",
          "X-GitHub-Api-Version": "2022-11-28",
        },
        cache: "no-store",
      });

      if (res.ok) {
        const json = (await res.json()) as {
          sha?: string;
          content?: string;
          encoding?: string;
        };
        if (json.content) {
          const decoded = Buffer.from(
            json.content.replace(/\n/g, ""),
            "base64",
          ).toString("utf8");
          const store = decryptStore(decoded, key);
          try {
            await fs.writeFile(TMP_STORE_PATH, decoded, "utf-8");
          } catch {
            // ignore
          }
          return { store, sha: json.sha, fromGitHub: true };
        }
      } else if (res.status === 404) {
        return { store: createEmptyStore(), sha: undefined, fromGitHub: true };
      }
    } catch {
      // Fall back to /tmp
    }
  }

  try {
    const tmpRaw = await fs.readFile(TMP_STORE_PATH, "utf-8");
    return { store: decryptStore(tmpRaw, key), fromGitHub: false };
  } catch {
    return { store: createEmptyStore(), fromGitHub: false };
  }
}

async function saveStoreToGitHub(
  store: LineAudienceStore,
  key: Buffer,
  sha?: string,
  commitMessage = "chore(line): update encrypted active audience [skip ci]",
): Promise<{ ok: boolean; conflict?: boolean }> {
  const encryptedText = encryptStore(store, key);

  try {
    await fs.writeFile(TMP_STORE_PATH, encryptedText, "utf-8");
  } catch {
    // ignore
  }

  const ghToken = process.env.GITHUB_TOKEN?.trim();
  const ghRepo = process.env.GITHUB_REPO?.trim();
  if (!ghToken || !ghRepo) {
    return { ok: true };
  }

  const apiUrl = `https://api.github.com/repos/${ghRepo}/contents/${DATA_FILE_PATH}`;
  const res = await fetch(apiUrl, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${ghToken}`,
      Accept: "application/vnd.github+json",
      "Content-Type": "application/json",
      "X-GitHub-Api-Version": "2022-11-28",
    },
    body: JSON.stringify({
      message: commitMessage,
      content: Buffer.from(encryptedText, "utf-8").toString("base64"),
      branch: DATA_BRANCH,
      ...(sha ? { sha } : {}),
    }),
  });

  if (res.ok) return { ok: true };
  if (res.status === 409 || res.status === 422) {
    return { ok: false, conflict: true };
  }
  return { ok: false };
}

export async function readLineAudienceStore(): Promise<{
  store: LineAudienceStore;
  storageReady: boolean;
}> {
  const key = getEncryptionKey();
  if (!key) {
    return { store: createEmptyStore(), storageReady: false };
  }
  const { store, fromGitHub } = await loadStoreFromGitHub(key);
  const storageReady = Boolean(
    fromGitHub && process.env.GITHUB_TOKEN && process.env.GITHUB_REPO,
  );
  return { store, storageReady };
}

function applyActivityUpdate(
  store: LineAudienceStore,
  update: LineUserActivityUpdate,
): boolean {
  const nowIso = update.timestamp || new Date().toISOString();
  const nowMs = Date.parse(nowIso);
  const existing = store.users[update.userId];

  if (!existing) {
    if (update.type === "unfollow") {
      store.users[update.userId] = {
        id: update.userId,
        firstSeenAt: nowIso,
        lastActiveAt: nowIso,
        subscribed: false,
        explicitSubscribed: false,
        blocked: true,
        interactions: 0,
      };
      return true;
    }
    store.users[update.userId] = {
      id: update.userId,
      firstSeenAt: nowIso,
      lastActiveAt: nowIso,
      subscribed: update.type !== "unsubscribe",
      explicitSubscribed: update.type === "subscribe",
      blocked: false,
      interactions: 1,
    };
    return true;
  }

  if (update.type === "unfollow") {
    if (existing.blocked && !existing.subscribed) return false;
    existing.blocked = true;
    existing.subscribed = false;
    existing.explicitSubscribed = false;
    return true;
  }

  if (update.type === "unsubscribe") {
    const changed = existing.subscribed || existing.explicitSubscribed || existing.blocked;
    existing.blocked = false;
    existing.subscribed = false;
    existing.explicitSubscribed = false;
    existing.lastActiveAt = nowIso;
    existing.interactions += 1;
    return changed;
  }

  if (update.type === "subscribe") {
    const changed = !existing.subscribed || !existing.explicitSubscribed || existing.blocked;
    existing.blocked = false;
    existing.subscribed = true;
    existing.explicitSubscribed = true;
    existing.lastActiveAt = nowIso;
    existing.interactions += 1;
    return changed || nowMs - Date.parse(existing.lastActiveAt) > INTERACTION_THROTTLE_MS;
  }

  if (update.type === "follow") {
    const wasBlocked = existing.blocked;
    existing.blocked = false;
    existing.subscribed = true;
    const oldMs = Date.parse(existing.lastActiveAt || "0");
    existing.lastActiveAt = nowIso;
    existing.interactions += 1;
    return wasBlocked || nowMs - oldMs > INTERACTION_THROTTLE_MS;
  }

  // Regular interaction ("interact")
  const oldMs = Date.parse(existing.lastActiveAt || "0");
  const shouldPersist =
    existing.blocked || nowMs - oldMs >= INTERACTION_THROTTLE_MS;
  if (!shouldPersist) return false;

  existing.blocked = false;
  existing.lastActiveAt = nowIso;
  existing.interactions += 1;
  return true;
}

export async function recordLineActivities(
  updates: LineUserActivityUpdate[],
): Promise<void> {
  if (updates.length === 0) return;
  const key = getEncryptionKey();
  if (!key) return;

  for (let attempt = 0; attempt < 3; attempt++) {
    const { store, sha } = await loadStoreFromGitHub(key);
    let dirty = false;
    for (const u of updates) {
      if (!u.userId) continue;
      if (applyActivityUpdate(store, u)) {
        dirty = true;
      }
    }
    if (!dirty) return;

    store.updatedAt = new Date().toISOString();
    const saved = await saveStoreToGitHub(store, key, sha);
    if (saved.ok || !saved.conflict) return;
  }
}

export async function appendBroadcastLog(
  log: Omit<LineBroadcastLog, "id">,
): Promise<void> {
  const key = getEncryptionKey();
  if (!key) return;

  for (let attempt = 0; attempt < 3; attempt++) {
    const { store, sha } = await loadStoreFromGitHub(key);
    store.broadcastLogs = [
      { ...log, id: `bc-${Date.now()}` },
      ...store.broadcastLogs,
    ].slice(0, 20);
    store.updatedAt = new Date().toISOString();
    const saved = await saveStoreToGitHub(
      store,
      key,
      sha,
      "chore(line): log precision broadcast [skip ci]",
    );
    if (saved.ok || !saved.conflict) return;
  }
}

export async function pruneAudienceStore(
  mode: "blocked" | "dormant_365d",
): Promise<{ removedCount: number; store: LineAudienceStore }> {
  const key = getEncryptionKey();
  if (!key) {
    return { removedCount: 0, store: createEmptyStore() };
  }

  const cutoffMs = Date.now() - 365 * 24 * 60 * 60 * 1000;

  for (let attempt = 0; attempt < 3; attempt++) {
    const { store, sha } = await loadStoreFromGitHub(key);
    let removedCount = 0;
    const nextUsers: Record<string, TrackedLineUser> = {};

    for (const [uid, user] of Object.entries(store.users)) {
      const shouldRemove =
        mode === "blocked"
          ? user.blocked
          : user.blocked || Date.parse(user.lastActiveAt || "0") < cutoffMs;
      if (shouldRemove) {
        removedCount += 1;
      } else {
        nextUsers[uid] = user;
      }
    }

    if (removedCount === 0) {
      return { removedCount: 0, store };
    }

    store.users = nextUsers;
    store.updatedAt = new Date().toISOString();
    const saved = await saveStoreToGitHub(
      store,
      key,
      sha,
      `chore(line): prune ${mode} users (${removedCount}) [skip ci]`,
    );
    if (saved.ok || !saved.conflict) {
      return { removedCount, store };
    }
  }

  const { store } = await loadStoreFromGitHub(key);
  return { removedCount: 0, store };
}

export function getRecipientIdsForFilter(
  store: LineAudienceStore,
  filter: AudienceFilterKey,
  nowMs = Date.now(),
): string[] {
  const DAY = 24 * 60 * 60 * 1000;
  const ids: string[] = [];

  for (const user of Object.values(store.users)) {
    if (user.blocked || !user.subscribed) continue;
    const lastMs = Date.parse(user.lastActiveAt || "0");

    switch (filter) {
      case "active_90d":
        if (nowMs - lastMs <= 90 * DAY) ids.push(user.id);
        break;
      case "active_180d":
        if (nowMs - lastMs <= 180 * DAY) ids.push(user.id);
        break;
      case "active_365d":
        if (nowMs - lastMs <= 365 * DAY) ids.push(user.id);
        break;
      case "explicit_subscribed":
        if (user.explicitSubscribed) ids.push(user.id);
        break;
      case "all_subscribed":
        ids.push(user.id);
        break;
    }
  }

  return ids;
}

export function summarizeAudience(
  store: LineAudienceStore,
  storageReady: boolean,
): AudienceSummary {
  const nowMs = Date.now();
  const DAY = 24 * 60 * 60 * 1000;
  const users = Object.values(store.users);

  let blockedCount = 0;
  let unsubscribedCount = 0;
  let dormantOver180dCount = 0;
  let dormantOver365dCount = 0;

  for (const u of users) {
    if (u.blocked) {
      blockedCount += 1;
      continue;
    }
    if (!u.subscribed) {
      unsubscribedCount += 1;
    }
    const ageMs = nowMs - Date.parse(u.lastActiveAt || "0");
    if (ageMs > 180 * DAY) dormantOver180dCount += 1;
    if (ageMs > 365 * DAY) dormantOver365dCount += 1;
  }

  return {
    updatedAt: store.updatedAt,
    storageReady,
    totalTracked: users.length,
    blockedCount,
    unsubscribedCount,
    dormantOver180dCount,
    dormantOver365dCount,
    countsByFilter: {
      active_90d: getRecipientIdsForFilter(store, "active_90d", nowMs).length,
      active_180d: getRecipientIdsForFilter(store, "active_180d", nowMs).length,
      active_365d: getRecipientIdsForFilter(store, "active_365d", nowMs).length,
      explicit_subscribed: getRecipientIdsForFilter(
        store,
        "explicit_subscribed",
        nowMs,
      ).length,
      all_subscribed: getRecipientIdsForFilter(store, "all_subscribed", nowMs)
        .length,
    },
    broadcastLogs: store.broadcastLogs.slice(0, 15),
  };
}
