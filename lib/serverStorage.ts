import {
  AuditRecord,
  Store,
  CustomBrandEntry,
  CustomCategoryEntry,
  normalizeKeralaDistrict,
} from "./types";
import { INITIAL_AUDITS, INITIAL_STORES } from "./seedData";
import {
  isR2Configured,
  uploadPhotoToR2,
  getPhotoFromR2,
  deletePhotoFromR2,
} from "./r2Storage";
import fs from "fs";
import path from "path";

// File path for local persistent central repository
const DATA_FILE = path.join(process.cwd(), ".central_data.json");
const TMP_DATA_FILE = "/tmp/central_data.json";

export interface CentralData {
  stores: Store[];
  audits: AuditRecord[];
  customCategories?: CustomCategoryEntry[];
  customBrands?: CustomBrandEntry[];
  adminPin?: string;
  allowRepAddCategory?: boolean;
  repAliases?: Record<string, string>;
  districtAliases?: Record<string, string>;
  deletedAuditIds?: string[];
  deletedStoreIds?: string[];
  deletedReps?: Record<string, string>;
  aiInsights?: {
    data: Record<string, unknown>;
    generatedAt: string;
    auditCount: number;
  } | null;
  lastUpdated: string;
}

// In-memory cache for serverless invocation lifecycle (short TTL for read deduplication only)
let memoryCache: CentralData | null = null;
let lastCacheFetchTime = 0;
const CACHE_TTL_MS = 3000; // 3 seconds max read cache on serverless container
const UPSTASH_TIMEOUT_MS = 12000; // 12s timeout for multi-MB JSON payloads
const LOCK_KEY = "fieldintel_central_lock";

// Dynamic Redis / KV credential resolver (supports all Vercel KV, Upstash, and REDIS_URL formats)
function getRedisCredentials(): { url: string; token: string } | null {
  // 1. Direct REST API URL & Token (standard for Vercel KV / Upstash)
  const directUrl =
    process.env.UPSTASH_REDIS_REST_URL ||
    process.env.KV_REST_API_URL ||
    process.env.REDIS_REST_URL;

  const directToken =
    process.env.UPSTASH_REDIS_REST_TOKEN ||
    process.env.KV_REST_API_TOKEN ||
    process.env.REDIS_REST_TOKEN;

  if (directUrl && directToken) {
    return {
      url: directUrl.replace(/\/+$/, ""),
      token: directToken.trim(),
    };
  }

  // 2. Parse from connection string (e.g. KV_URL or REDIS_URL like rediss://default:token@endpoint.upstash.io:6379)
  const connStr =
    process.env.KV_URL ||
    process.env.REDIS_URL ||
    process.env.UPSTASH_REDIS_URL;

  if (connStr && connStr.startsWith("redis")) {
    try {
      const parsed = new URL(connStr);
      const host = parsed.hostname;
      const token = parsed.password || parsed.username;
      if (host && token) {
        return {
          url: `https://${host}`,
          token: token,
        };
      }
    } catch {
      // ignore parse failure
    }
  }

  return null;
}

export function isCloudStorageConfigured(): boolean {
  return getRedisCredentials() !== null;
}

const CHUNK_SIZE = 650_000; // 650KB chars per key to stay safely under Upstash 1MB request/response limit
const CHUNK_PREFIX = "fieldintel_central_data:chunk:";
const VERSION_KEY = "fieldintel_central_version";
const PHOTO_PREFIX = "fieldintel_photo:";
const PHOTOS_FILE = path.join(process.cwd(), ".central_photos.json");
const TMP_PHOTOS_FILE = "/tmp/central_photos.json";

function loadLocalPhotos(): Record<string, string> {
  try {
    if (fs.existsSync(PHOTOS_FILE)) {
      return JSON.parse(fs.readFileSync(PHOTOS_FILE, "utf-8"));
    }
    if (fs.existsSync(TMP_PHOTOS_FILE)) {
      return JSON.parse(fs.readFileSync(TMP_PHOTOS_FILE, "utf-8"));
    }
  } catch {
    // ignore
  }
  return {};
}

function saveLocalPhotos(photos: Record<string, string>) {
  try {
    fs.writeFileSync(PHOTOS_FILE, JSON.stringify(photos), "utf-8");
    return;
  } catch {
    // read-only cwd fallback
  }
  try {
    fs.writeFileSync(TMP_PHOTOS_FILE, JSON.stringify(photos), "utf-8");
  } catch {
    // ignore
  }
}

export async function saveAuditPhotoAsync(auditId: string, photoData: string): Promise<void> {
  if (!auditId || !photoData) return;

  // 1. Prefer Cloudflare R2 (zero egress bandwidth, offloads Redis completely)
  if (isR2Configured()) {
    const r2Ok = await uploadPhotoToR2(auditId, photoData);
    if (r2Ok) {
      return;
    }
    console.warn(`R2 upload failed for ${auditId}; falling back to Redis/local`);
  }

  // 2. Fallback: Upstash Redis
  const creds = getRedisCredentials();
  if (creds) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), UPSTASH_TIMEOUT_MS);
    try {
      const res = await fetch(`${creds.url}`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${creds.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(["SET", `${PHOTO_PREFIX}${auditId}`, photoData]),
        signal: controller.signal,
      });
      if (!res.ok) {
        console.warn(`Failed to save photo ${auditId} to Upstash: HTTP ${res.status}`);
      }
      return;
    } catch (err) {
      console.warn(`Failed to save photo ${auditId} to Upstash:`, err);
      return;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  const photos = loadLocalPhotos();
  photos[auditId] = photoData;
  saveLocalPhotos(photos);
}

export async function getAuditPhotoAsync(auditId: string): Promise<string | null> {
  if (!auditId) return null;

  const r2Enabled = isR2Configured();

  // 1. Check Cloudflare R2 first
  if (r2Enabled) {
    const r2Photo = await getPhotoFromR2(auditId);
    if (r2Photo) {
      return r2Photo;
    }
  }

  // 2. Fallback: check Upstash Redis (and auto-migrate to R2 + free Redis space)
  const creds = getRedisCredentials();
  if (creds) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), UPSTASH_TIMEOUT_MS);
    try {
      const res = await fetch(`${creds.url}/get/${PHOTO_PREFIX}${encodeURIComponent(auditId)}`, {
        headers: { Authorization: `Bearer ${creds.token}` },
        cache: "no-store",
        signal: controller.signal,
      });
      if (res.ok) {
        const json = await res.json();
        if (typeof json.result === "string" && json.result.length > 0) {
          const redisPhoto = json.result;
          if (r2Enabled) {
            const migrated = await uploadPhotoToR2(auditId, redisPhoto);
            if (migrated) {
              // Remove from Redis once safely stored in R2
              fetch(`${creds.url}`, {
                method: "POST",
                headers: {
                  Authorization: `Bearer ${creds.token}`,
                  "Content-Type": "application/json",
                },
                body: JSON.stringify(["DEL", `${PHOTO_PREFIX}${auditId}`]),
              }).catch(() => {});
            }
          }
          return redisPhoto;
        }
      }
    } catch (err) {
      console.warn(`Failed to fetch photo ${auditId} from Upstash:`, err);
    } finally {
      clearTimeout(timeoutId);
    }
  }

  const localPhotos = loadLocalPhotos();
  if (localPhotos[auditId]) return localPhotos[auditId];

  // Legacy fallback: check inline photoData if not yet migrated
  const central = await getCentralDataAsync();
  const match = central.audits.find((a) => a.id === auditId);
  if (match?.photoData && r2Enabled) {
    await uploadPhotoToR2(auditId, match.photoData);
  }
  return match?.photoData || null;
}

export async function deleteAuditPhotoAsync(auditId: string): Promise<void> {
  if (!auditId) return;

  if (isR2Configured()) {
    await deletePhotoFromR2(auditId);
  }

  const creds = getRedisCredentials();
  if (creds) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 4000);
    try {
      await fetch(`${creds.url}`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${creds.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(["DEL", `${PHOTO_PREFIX}${auditId}`]),
        signal: controller.signal,
      });
    } catch {
      // ignore
    } finally {
      clearTimeout(timeoutId);
    }
    return;
  }

  const photos = loadLocalPhotos();
  if (photos[auditId]) {
    delete photos[auditId];
    saveLocalPhotos(photos);
  }
}

async function getUpstashVersionAsync(): Promise<string | null> {
  const creds = getRedisCredentials();
  if (!creds) return null;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 3000);
  try {
    const res = await fetch(`${creds.url}/get/${VERSION_KEY}`, {
      headers: { Authorization: `Bearer ${creds.token}` },
      cache: "no-store",
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const json = await res.json();
    return typeof json?.result === "string" ? json.result : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

async function setUpstashVersionAsync(version: string): Promise<void> {
  const creds = getRedisCredentials();
  if (!creds || !version) return;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 3000);
  try {
    await fetch(`${creds.url}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${creds.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(["SET", VERSION_KEY, version]),
      signal: controller.signal,
    });
  } catch {
    // Non-fatal: reads will fall back to full load
  } finally {
    clearTimeout(timeoutId);
  }
}

// Helper: load from Upstash Redis / Vercel KV if configured (supports transparent chunking)
async function loadFromUpstash(): Promise<
  { ok: true; data: CentralData | null } | { ok: false; error: string }
> {
  const creds = getRedisCredentials();
  if (!creds) return { ok: false, error: "Cloud storage not configured" };

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), UPSTASH_TIMEOUT_MS);
  try {
    const res = await fetch(`${creds.url}/get/fieldintel_central_data`, {
      headers: { Authorization: `Bearer ${creds.token}` },
      cache: "no-store",
      signal: controller.signal,
    });
    if (!res.ok) {
      return { ok: false, error: `Upstash HTTP ${res.status}` };
    }
    const json = await res.json();
    if (!json.result) {
      return { ok: true, data: null };
    }

    const parsed = typeof json.result === "string" ? JSON.parse(json.result) : json.result;

    // Handle chunked storage for payloads > 650KB
    if (parsed && parsed.__chunked === true && typeof parsed.chunkCount === "number") {
      const chunkIndices = Array.from({ length: parsed.chunkCount }, (_, i) => i);
      const chunkStrings = await Promise.all(
        chunkIndices.map(async (i) => {
          const cRes = await fetch(`${creds.url}/get/${CHUNK_PREFIX}${i}`, {
            headers: { Authorization: `Bearer ${creds.token}` },
            cache: "no-store",
            signal: controller.signal,
          });
          if (!cRes.ok) {
            throw new Error(`Chunk ${i} HTTP ${cRes.status}`);
          }
          const cJson = await cRes.json();
          if (typeof cJson.result !== "string") {
            throw new Error(`Chunk ${i} missing or invalid`);
          }
          return cJson.result;
        })
      );
      const fullData = JSON.parse(chunkStrings.join("")) as CentralData;
      return { ok: true, data: fullData };
    }

    return { ok: true, data: parsed };
  } catch (err: any) {
    console.warn("Upstash Redis load failed:", err);
    return { ok: false, error: err?.message || "Upstash Redis load failed" };
  } finally {
    clearTimeout(timeoutId);
  }
}

// Helper: save to Upstash Redis / Vercel KV if configured (auto-chunks >650KB payloads)
async function saveToUpstash(data: CentralData): Promise<{ ok: boolean; error?: string }> {
  const creds = getRedisCredentials();
  if (!creds) return { ok: false, error: "Cloud storage not configured" };

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), UPSTASH_TIMEOUT_MS);
  try {
    const rawJson = JSON.stringify(data);

    if (rawJson.length <= CHUNK_SIZE) {
      const res = await fetch(`${creds.url}/set/fieldintel_central_data`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${creds.token}`,
          "Content-Type": "application/json",
        },
        body: rawJson,
        signal: controller.signal,
      });
      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        return { ok: false, error: `Upstash save HTTP ${res.status}: ${errText}` };
      }
      return { ok: true };
    }

    // Payload > 650KB: split into chunks so every Upstash request stays < 1MB
    const chunks: string[] = [];
    for (let offset = 0; offset < rawJson.length; offset += CHUNK_SIZE) {
      chunks.push(rawJson.slice(offset, offset + CHUNK_SIZE));
    }

    await Promise.all(
      chunks.map(async (chunk, i) => {
        const cRes = await fetch(`${creds.url}`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${creds.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(["SET", `${CHUNK_PREFIX}${i}`, chunk]),
          signal: controller.signal,
        });
        if (!cRes.ok) {
          const errText = await cRes.text().catch(() => "");
          throw new Error(`Chunk ${i} save HTTP ${cRes.status}: ${errText}`);
        }
        const cJson = await cRes.json().catch(() => ({}));
        if (cJson?.error) {
          throw new Error(`Chunk ${i} Redis error: ${cJson.error}`);
        }
      })
    );

    const manifest = {
      __chunked: true,
      chunkCount: chunks.length,
      totalLength: rawJson.length,
      lastUpdated: data.lastUpdated,
    };
    const mRes = await fetch(`${creds.url}/set/fieldintel_central_data`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${creds.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(manifest),
      signal: controller.signal,
    });
    if (!mRes.ok) {
      const errText = await mRes.text().catch(() => "");
      return { ok: false, error: `Upstash manifest HTTP ${mRes.status}: ${errText}` };
    }
    return { ok: true };
  } catch (err: any) {
    console.warn("Upstash Redis save failed:", err);
    return { ok: false, error: err?.message || "Upstash Redis save failed" };
  } finally {
    clearTimeout(timeoutId);
  }
}

// Distributed lock around read-modify-write operations to prevent multi-container overwrites
async function withCloudWriteLock<T>(fn: () => Promise<T>): Promise<T> {
  const creds = getRedisCredentials();
  if (!creds) {
    return fn();
  }

  const lockToken = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  let acquired = false;
  let lockUnsupported = false;
  const maxAttempts = 10;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 4000);
    try {
      const res = await fetch(`${creds.url}`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${creds.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(["SET", LOCK_KEY, lockToken, "NX", "PX", "15000"]),
        cache: "no-store",
        signal: controller.signal,
      });
      if (res.ok) {
        const json = await res.json();
        if (json.result === "OK") {
          acquired = true;
          break;
        }
        if (json.error) {
          console.warn("Upstash lock command error; proceeding without lock:", json.error);
          lockUnsupported = true;
          break;
        }
      } else if (res.status === 400 || res.status === 404 || res.status === 405) {
        // Provider does not support POST command array; do not block all syncs
        console.warn(`Upstash lock returned HTTP ${res.status}; proceeding without lock.`);
        lockUnsupported = true;
        break;
      }
    } catch {
      // transient error; retry briefly
    } finally {
      clearTimeout(timeoutId);
    }

    const jitterMs = 200 + Math.floor(Math.random() * 200);
    await new Promise((r) => setTimeout(r, jitterMs));
  }

  if (!acquired && !lockUnsupported) {
    throw new Error("Central database is busy syncing another submission. Please try again.");
  }

  try {
    return await fn();
  } finally {
    if (acquired) {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3000);
      try {
        await fetch(`${creds.url}`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${creds.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify([
            "EVAL",
            "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end",
            "1",
            LOCK_KEY,
            lockToken,
          ]),
          signal: controller.signal,
        });
      } catch {
        // Lock has 15s PX TTL as safety fallback
      } finally {
        clearTimeout(timeoutId);
      }
    }
  }
}

function loadLocalFile(): CentralData | null {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const content = fs.readFileSync(DATA_FILE, "utf-8");
      return JSON.parse(content);
    }
    if (fs.existsSync(TMP_DATA_FILE)) {
      const content = fs.readFileSync(TMP_DATA_FILE, "utf-8");
      return JSON.parse(content);
    }
  } catch (err) {
    // Ignore read errors
  }
  return null;
}

function saveLocalFile(data: CentralData) {
  // Try writing to cwd (works locally on PC/laptop)
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), "utf-8");
    return;
  } catch (err) {
    // On Vercel serverless, cwd is read-only, so try /tmp
  }

  try {
    fs.writeFileSync(TMP_DATA_FILE, JSON.stringify(data, null, 2), "utf-8");
  } catch (err) {
    // Ignore
  }
}

export async function getCentralDataAsync(
  forceRefresh = false,
  requireFreshCloud = false
): Promise<CentralData> {
  const cloudConfigured = isCloudStorageConfigured();

  // For write operations when cloud storage is configured, NEVER use stale memoryCache or fallbacks
  if (requireFreshCloud && cloudConfigured) {
    const upstashRes = await loadFromUpstash();
    if (!upstashRes.ok) {
      throw new Error(`Cloud database unreachable (${upstashRes.error}); write aborted to prevent data loss.`);
    }
    if (upstashRes.data) {
      memoryCache = upstashRes.data;
      lastCacheFetchTime = Date.now();
      return upstashRes.data;
    }
    const emptyData: CentralData = {
      stores: [],
      audits: [],
      customCategories: [],
      customBrands: [],
      adminPin: "9999",
      lastUpdated: new Date().toISOString(),
    };
    memoryCache = emptyData;
    lastCacheFetchTime = Date.now();
    return emptyData;
  }

  // If memory cache is fresh (within short TTL) and not forced, return immediately
  if (!forceRefresh && memoryCache && (Date.now() - lastCacheFetchTime < CACHE_TTL_MS)) {
    return memoryCache;
  }

  // 1. Try Upstash Redis / Vercel KV if configured
  if (cloudConfigured) {
    // Lightweight ~50-byte version check: if unchanged, reuse memoryCache without downloading full JSON
    if (!forceRefresh && memoryCache && memoryCache.lastUpdated) {
      const remoteVersion = await getUpstashVersionAsync();
      if (remoteVersion && remoteVersion === memoryCache.lastUpdated) {
        lastCacheFetchTime = Date.now();
        return memoryCache;
      }
    }

    const upstashRes = await loadFromUpstash();
    if (upstashRes.ok && upstashRes.data) {
      memoryCache = upstashRes.data;
      lastCacheFetchTime = Date.now();
      return upstashRes.data;
    }
  }

  // 2. Try in-memory cache
  if (memoryCache && (memoryCache.audits.length > 0 || memoryCache.stores.length > 0)) {
    return memoryCache;
  }

  // 3. Try local filesystem
  const fileData = loadLocalFile();
  if (fileData) {
    memoryCache = fileData;
    lastCacheFetchTime = Date.now();
    return fileData;
  }

  return {
    stores: [],
    audits: [],
    customCategories: [],
    customBrands: [],
    adminPin: "9999",
    lastUpdated: new Date().toISOString(),
  };
}

export async function saveCentralDataAsync(data: CentralData): Promise<void> {
  if (isCloudStorageConfigured()) {
    const saveRes = await saveToUpstash(data);
    if (!saveRes.ok) {
      throw new Error(`Failed to persist to cloud database (${saveRes.error})`);
    }
    await setUpstashVersionAsync(data.lastUpdated);
  }
  memoryCache = data;
  lastCacheFetchTime = Date.now();
  saveLocalFile(data);
}

// Synchronous fallbacks for backwards compatibility
export function getCentralAudits(): AuditRecord[] {
  if (memoryCache) return memoryCache.audits;
  const fileData = loadLocalFile();
  return fileData ? fileData.audits : [];
}

export function getCentralStores(): Store[] {
  if (memoryCache) return memoryCache.stores;
  const fileData = loadLocalFile();
  return fileData ? fileData.stores : [];
}

export async function resetCentralDataAsync(): Promise<void> {
  return withCloudWriteLock(async () => {
    const cleanData: CentralData = {
      stores: [],
      audits: [],
      customCategories: [],
      customBrands: [],
      lastUpdated: new Date().toISOString(),
    };
    await saveCentralDataAsync(cleanData);
  });
}

export async function deleteCentralBrandAsync(brandName: string, category?: string): Promise<CentralData> {
  return withCloudWriteLock(async () => {
    const data = await getCentralDataAsync(true, true);
    const targetBrand = brandName.trim().toLowerCase();
    const targetCat = category ? category.trim().toLowerCase() : null;

    const filteredBrands = (data.customBrands || []).filter((b) => {
      const bName = b.brand.trim().toLowerCase();
      const bCat = (b.category || "").trim().toLowerCase();
      if (targetCat) {
        return !(bName === targetBrand && bCat === targetCat);
      }
      return bName !== targetBrand;
    });

    const updated: CentralData = {
      ...data,
      customBrands: filteredBrands,
      lastUpdated: new Date().toISOString(),
    };
    await saveCentralDataAsync(updated);
    return updated;
  });
}

export async function deleteCentralCategoryAsync(
  categoryName: string,
  reassignToCategory?: string
): Promise<CentralData> {
  return withCloudWriteLock(async () => {
    const data = await getCentralDataAsync(true, true);
    const targetCat = categoryName.trim().toLowerCase();
    const cleanReassign = reassignToCategory ? reassignToCategory.trim() : "";

    const filteredCategories = (data.customCategories || []).filter(
      (c) => c.name.trim().toLowerCase() !== targetCat && c.id.toLowerCase() !== targetCat
    );

    // Also remove brands belonging to this category or reassign them
    const updatedBrands = (data.customBrands || [])
      .map((b) => {
        if ((b.category || "").trim().toLowerCase() === targetCat) {
          return cleanReassign ? { ...b, category: cleanReassign } : null;
        }
        return b;
      })
      .filter(Boolean) as CustomBrandEntry[];

    // Update audits: if reassign target provided, migrate them to the correct category
    const updatedAudits = data.audits.map((a) => {
      if ((a.category || "").trim().toLowerCase() === targetCat) {
        return cleanReassign ? { ...a, category: cleanReassign } : a;
      }
      return a;
    });

    const updated: CentralData = {
      ...data,
      audits: updatedAudits,
      customCategories: filteredCategories,
      customBrands: updatedBrands,
      lastUpdated: new Date().toISOString(),
    };
    await saveCentralDataAsync(updated);
    return updated;
  });
}

export async function updateAuditCategoryAsync(
  auditId: string,
  newCategory: string
): Promise<CentralData> {
  return withCloudWriteLock(async () => {
    const data = await getCentralDataAsync(true, true);
    const cleanCat = newCategory.trim();
    const updatedAudits = data.audits.map((a) => {
      if (a.id === auditId) {
        return { ...a, category: cleanCat };
      }
      return a;
    });
    const updated: CentralData = {
      ...data,
      audits: updatedAudits,
      lastUpdated: new Date().toISOString(),
    };
    await saveCentralDataAsync(updated);
    return updated;
  });
}

export async function updateCentralAuditAsync(
  auditId: string,
  patch: Partial<Pick<AuditRecord, "mrp" | "shelfFacings" | "shelfPosition" | "turnoverSpeed" | "notes">>
): Promise<CentralData> {
  return withCloudWriteLock(async () => {
    const data = await getCentralDataAsync(true, true);
    const updatedAudits = data.audits.map((a) => {
      if (a.id !== auditId) return a;
      const nextMrp = patch.mrp !== undefined && patch.mrp > 0 ? patch.mrp : a.mrp;
      const nextCustomerPrice = a.customerPrice === a.mrp ? nextMrp : a.customerPrice;
      const nextMarginPct =
        a.retailerCost > 0 && nextMrp > 0
          ? parseFloat((((nextMrp - a.retailerCost) / nextMrp) * 100).toFixed(2))
          : a.retailerMarginPct;

      return {
        ...a,
        mrp: nextMrp,
        customerPrice: nextCustomerPrice,
        retailerMarginPct: nextMarginPct,
        shelfFacings: patch.shelfFacings !== undefined ? patch.shelfFacings : a.shelfFacings,
        shelfPosition: patch.shelfPosition !== undefined ? patch.shelfPosition : a.shelfPosition,
        turnoverSpeed: patch.turnoverSpeed !== undefined ? patch.turnoverSpeed : a.turnoverSpeed,
        notes: patch.notes !== undefined ? patch.notes : a.notes,
      };
    });

    const updated: CentralData = {
      ...data,
      audits: updatedAudits,
      lastUpdated: new Date().toISOString(),
    };
    await saveCentralDataAsync(updated);
    return updated;
  });
}

export async function mergeDistrictAsync(
  sourceDistrict: string,
  targetDistrict: string
): Promise<CentralData> {
  return withCloudWriteLock(async () => {
    const data = await getCentralDataAsync(true, true);
    const srcKey = sourceDistrict.trim().toLowerCase();
    const cleanTarget = targetDistrict.trim();

    const updatedStores = data.stores.map((s) => {
      const sDist = (s.district || "Unassigned").trim().toLowerCase();
      if (sDist === srcKey) {
        return {
          ...s,
          district: cleanTarget,
          state: !s.state || s.state === "State" ? "Kerala" : s.state,
        };
      }
      return s;
    });

    const updatedAudits = data.audits.map((a) => {
      const aDist = (a.district || "Unassigned").trim().toLowerCase();
      if (aDist === srcKey) {
        return {
          ...a,
          district: cleanTarget,
          state: !a.state || a.state === "State" ? "Kerala" : a.state,
        };
      }
      return a;
    });

    // Persist district alias so stale rep devices cannot revert merged districts on future syncs
    const nextDistrictAliases: Record<string, string> = { ...(data.districtAliases || {}) };
    if (srcKey !== cleanTarget.toLowerCase()) {
      nextDistrictAliases[srcKey] = cleanTarget;
    }
    Object.keys(nextDistrictAliases).forEach((k) => {
      if (nextDistrictAliases[k].trim().toLowerCase() === srcKey) {
        nextDistrictAliases[k] = cleanTarget;
      }
    });

    const updated: CentralData = {
      ...data,
      stores: updatedStores,
      audits: updatedAudits,
      districtAliases: nextDistrictAliases,
      lastUpdated: new Date().toISOString(),
    };
    await saveCentralDataAsync(updated);
    return updated;
  });
}

export async function mergeRepAsync(
  sourceRep: string,
  targetRep: string
): Promise<CentralData> {
  return withCloudWriteLock(async () => {
    const data = await getCentralDataAsync(true, true);
    const srcKey = sourceRep.trim().toLowerCase();
    const cleanTarget = targetRep.trim();

    const updatedAudits = data.audits.map((a) => {
      if ((a.repName || "").trim().toLowerCase() === srcKey) {
        return { ...a, repName: cleanTarget };
      }
      return a;
    });

    const updatedStores = data.stores.map((s) => {
      if ((s.addedByRep || "").trim().toLowerCase() === srcKey) {
        return { ...s, addedByRep: cleanTarget };
      }
      return s;
    });

    // Persist alias mapping so future audits from the same rep device auto-resolve to the corrected name
    const nextAliases: Record<string, string> = { ...(data.repAliases || {}) };
    if (srcKey !== cleanTarget.toLowerCase()) {
      nextAliases[srcKey] = cleanTarget;
    }
    Object.keys(nextAliases).forEach((k) => {
      if (nextAliases[k].trim().toLowerCase() === srcKey) {
        nextAliases[k] = cleanTarget;
      }
    });

    const updated: CentralData = {
      ...data,
      stores: updatedStores,
      audits: updatedAudits,
      repAliases: nextAliases,
      lastUpdated: new Date().toISOString(),
    };
    await saveCentralDataAsync(updated);
    return updated;
  });
}

export async function deleteRepAsync(repName: string): Promise<CentralData> {
  return withCloudWriteLock(async () => {
    const data = await getCentralDataAsync(true, true);
    const targetKey = repName.trim().toLowerCase();

    const auditsToDelete = data.audits.filter(
      (a) => (a.repName || "").trim().toLowerCase() === targetKey
    );
    const remainingAudits = data.audits.filter(
      (a) => (a.repName || "").trim().toLowerCase() !== targetKey
    );

    const remainingStoreIdsWithAudits = new Set(
      remainingAudits.map((a) => a.storeId).filter(Boolean)
    );

    // Delete shops added by this rep unless other reps have remaining audits at those shops
    const remainingStores = data.stores
      .filter((s) => {
        const addedByTarget = (s.addedByRep || "").trim().toLowerCase() === targetKey;
        if (!addedByTarget) return true;
        return remainingStoreIdsWithAudits.has(s.id);
      })
      .map((s) => {
        if ((s.addedByRep || "").trim().toLowerCase() === targetKey) {
          return { ...s, addedByRep: "Admin" };
        }
        return s;
      });

    // Clean any repAliases referencing the deleted rep
    const nextAliases: Record<string, string> = {};
    Object.entries(data.repAliases || {}).forEach(([k, v]) => {
      if (k.trim().toLowerCase() !== targetKey && v.trim().toLowerCase() !== targetKey) {
        nextAliases[k] = v;
      }
    });

    // Record tombstones so stale devices/browsers cannot resurrect deleted rep entries
    const deletedStoreIdsFromRep = data.stores
      .filter((s) => {
        const addedByTarget = (s.addedByRep || "").trim().toLowerCase() === targetKey;
        return addedByTarget && !remainingStoreIdsWithAudits.has(s.id);
      })
      .map((s) => s.id);
    const nextDeletedAuditIds = Array.from(
      new Set([...(data.deletedAuditIds || []), ...auditsToDelete.map((a) => a.id)])
    ).slice(-2000);
    const nextDeletedStoreIds = Array.from(
      new Set([...(data.deletedStoreIds || []), ...deletedStoreIdsFromRep])
    ).slice(-2000);
    const nextDeletedReps: Record<string, string> = {
      ...(data.deletedReps || {}),
      [targetKey]: new Date().toISOString(),
    };

    const updated: CentralData = {
      ...data,
      stores: remainingStores,
      audits: remainingAudits,
      repAliases: nextAliases,
      deletedAuditIds: nextDeletedAuditIds,
      deletedStoreIds: nextDeletedStoreIds,
      deletedReps: nextDeletedReps,
      lastUpdated: new Date().toISOString(),
    };

    await saveCentralDataAsync(updated);

    // Clean up associated photos from R2/Redis in batches
    const photoAuditIds = auditsToDelete
      .filter((a) => a.hasPhoto || a.photoData)
      .map((a) => a.id);
    for (let i = 0; i < photoAuditIds.length; i += 10) {
      await Promise.all(photoAuditIds.slice(i, i + 10).map((id) => deleteAuditPhotoAsync(id)));
    }

    return updated;
  });
}

export async function deleteCentralStoreAsync(storeId: string): Promise<CentralData> {
  return withCloudWriteLock(async () => {
    const data = await getCentralDataAsync(true, true);
    const filteredStores = data.stores.filter((s) => s.id !== storeId);
    const nextDeletedStoreIds = Array.from(
      new Set([...(data.deletedStoreIds || []), storeId])
    ).slice(-2000);
    const updated: CentralData = {
      ...data,
      stores: filteredStores,
      deletedStoreIds: nextDeletedStoreIds,
      lastUpdated: new Date().toISOString(),
    };
    await saveCentralDataAsync(updated);
    return updated;
  });
}

export async function deleteCentralAuditAsync(auditId: string): Promise<CentralData> {
  return withCloudWriteLock(async () => {
    const data = await getCentralDataAsync(true, true);
    const filteredAudits = data.audits.filter((a) => a.id !== auditId);
    const nextDeletedAuditIds = Array.from(
      new Set([...(data.deletedAuditIds || []), auditId])
    ).slice(-2000);
    const updated: CentralData = {
      ...data,
      audits: filteredAudits,
      deletedAuditIds: nextDeletedAuditIds,
      lastUpdated: new Date().toISOString(),
    };
    await saveCentralDataAsync(updated);
    await deleteAuditPhotoAsync(auditId);
    return updated;
  });
}

export async function setCentralAdminPinAsync(pin: string): Promise<string> {
  return withCloudWriteLock(async () => {
    const data = await getCentralDataAsync(true, true);
    const cleanPin = pin.trim();
    const updated: CentralData = {
      ...data,
      adminPin: cleanPin,
      lastUpdated: new Date().toISOString(),
    };
    await saveCentralDataAsync(updated);
    return cleanPin;
  });
}

export async function getCentralAdminPinAsync(): Promise<string> {
  const data = await getCentralDataAsync();
  return data.adminPin || "9999";
}

export async function setCentralCategoryPolicyAsync(allowed: boolean): Promise<boolean> {
  return withCloudWriteLock(async () => {
    const data = await getCentralDataAsync(true, true);
    const updated: CentralData = {
      ...data,
      allowRepAddCategory: Boolean(allowed),
      lastUpdated: new Date().toISOString(),
    };
    await saveCentralDataAsync(updated);
    return Boolean(allowed);
  });
}

export async function saveCentralAiInsightsAsync(
  insightsData: Record<string, unknown>,
  auditCount: number
): Promise<{ data: Record<string, unknown>; generatedAt: string; auditCount: number }> {
  return withCloudWriteLock(async () => {
    const current = await getCentralDataAsync(true, true);
    const entry = {
      data: insightsData,
      generatedAt: new Date().toISOString(),
      auditCount,
    };
    const updated: CentralData = {
      ...current,
      aiInsights: entry,
      lastUpdated: new Date().toISOString(),
    };
    await saveCentralDataAsync(updated);
    return entry;
  });
}

export async function syncCentralDataAsync(
  incomingAudits: AuditRecord[],
  incomingStores: Store[],
  incomingCategories: CustomCategoryEntry[] = [],
  incomingBrands: CustomBrandEntry[] = [],
  isAdmin: boolean = false
): Promise<{
  audits: AuditRecord[];
  stores: Store[];
  categories: CustomCategoryEntry[];
  brands: CustomBrandEntry[];
  addedAuditsCount: number;
  addedStoresCount: number;
  allowRepAddCategory: boolean;
  repAliases: Record<string, string>;
}> {
  return withCloudWriteLock(async () => {
    const current = await getCentralDataAsync(true, true);
    const isRepCategoryAllowed = Boolean(current.allowRepAddCategory);

  const repAliases = current.repAliases || {};
  const resolveRepAlias = (name?: string) => {
    if (!name) return name;
    return repAliases[name.trim().toLowerCase()] || name;
  };

  const districtAliases = current.districtAliases || {};
  const resolveDistrictAlias = (raw?: string) => {
    if (!raw) return raw;
    const key = raw.trim().toLowerCase();
    return districtAliases[key] || normalizeKeralaDistrict(raw) || raw;
  };

  const deletedAuditSet = new Set(current.deletedAuditIds || []);
  const deletedStoreSet = new Set(current.deletedStoreIds || []);
  const deletedReps = current.deletedReps || {};
  const isAuditBlockedByDeletion = (a: AuditRecord) => {
    if (deletedAuditSet.has(a.id)) return true;
    const rawRepKey = (a.repName || "").trim().toLowerCase();
    const resolvedRepKey = (resolveRepAlias(a.repName) || a.repName || "").trim().toLowerCase();
    const deletedAt = deletedReps[rawRepKey] || deletedReps[resolvedRepKey];
    if (deletedAt) {
      const auditTime = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const deletedTime = new Date(deletedAt).getTime();
      if (auditTime <= deletedTime) return true;
    }
    return false;
  };

  // 1. Merge Stores (preserve Admin-cleaned district/state/addedByRep & respect deletedStoreSet)
  const storeMap = new Map<string, Store>();
  current.stores.forEach((s) => storeMap.set(s.id, s));
  let addedStoresCount = 0;
  incomingStores.forEach((s) => {
    if (deletedStoreSet.has(s.id)) return;
    const existing = storeMap.get(s.id);
    if (!existing) {
      addedStoresCount++;
      storeMap.set(s.id, {
        ...s,
        district: resolveDistrictAlias(s.district) || s.district,
        addedByRep: resolveRepAlias(s.addedByRep) || s.addedByRep,
      });
    } else {
      storeMap.set(s.id, {
        ...s,
        district: resolveDistrictAlias(existing.district || s.district) || existing.district,
        state: existing.state || s.state,
        addedByRep: resolveRepAlias(existing.addedByRep || s.addedByRep) || existing.addedByRep,
      });
    }
  });

  // 2. Merge Audits (preserve Admin-cleaned category/district/repName & offload photos to separate keys)
  const auditMap = new Map<string, AuditRecord>();
  const photosToOffload = new Map<string, string>();

  current.audits.forEach((a) => {
    if (a.photoData) {
      photosToOffload.set(a.id, a.photoData);
    }
    auditMap.set(a.id, {
      ...a,
      hasPhoto: Boolean(a.hasPhoto || a.photoData),
      photoData: undefined,
    });
  });

  let addedAuditsCount = 0;
  incomingAudits.forEach((a) => {
    if (isAuditBlockedByDeletion(a)) return;
    const existing = auditMap.get(a.id);
    const hasPhoto = Boolean(a.hasPhoto || a.photoData || existing?.hasPhoto);
    if (a.photoData && !existing?.hasPhoto) {
      photosToOffload.set(a.id, a.photoData);
    }
    if (!existing) {
      addedAuditsCount++;
      auditMap.set(a.id, {
        ...a,
        district: resolveDistrictAlias(a.district) || a.district,
        repName: resolveRepAlias(a.repName) || a.repName,
        hasPhoto,
        photoData: undefined,
        synced: true,
      });
    } else {
      auditMap.set(a.id, {
        ...a,
        category: existing.category || a.category,
        district: resolveDistrictAlias(existing.district || a.district) || existing.district,
        repName: resolveRepAlias(existing.repName || a.repName) || existing.repName,
        hasPhoto,
        photoData: undefined,
        synced: true,
      });
    }
  });

  // Persist new/migrated photos into individual Redis keys in parallel batches
  if (photosToOffload.size > 0) {
    const entries = Array.from(photosToOffload.entries());
    for (let i = 0; i < entries.length; i += 10) {
      const batch = entries.slice(i, i + 10);
      await Promise.all(batch.map(([id, data]) => saveAuditPhotoAsync(id, data)));
    }
  }

  // 3. Merge Custom Categories (Only allowed if admin or category creation is unlocked for reps)
  const categoryMap = new Map<string, CustomCategoryEntry>();
  (current.customCategories || []).forEach((c) =>
    categoryMap.set(c.name.trim().toLowerCase(), c)
  );

  if (isRepCategoryAllowed || isAdmin) {
    incomingCategories.forEach((c) => {
      if (c && c.name) {
        categoryMap.set(c.name.trim().toLowerCase(), c);
      }
    });
  }

  // 4. Merge Custom Brands
  const brandMap = new Map<string, CustomBrandEntry>();
  (current.customBrands || []).forEach((b) =>
    brandMap.set(`${(b.category || "General").toLowerCase()}:::${b.brand.toLowerCase()}`, b)
  );
  incomingBrands.forEach((b) => {
    if (b && b.brand) {
      const key = `${(b.category || "General").toLowerCase()}:::${b.brand.toLowerCase()}`;
      const existing = brandMap.get(key);
      if (existing) {
        const variants = Array.from(new Set([...existing.variants, ...(b.variants || [])]));
        const commonSizes = Array.from(new Set([...existing.commonSizes, ...(b.commonSizes || [])]));
        brandMap.set(key, { ...existing, variants, commonSizes });
      } else {
        brandMap.set(key, b);
      }
    }
  });

  // 5. Automatically harvest brands and variants from audits (do NOT harvest rogue categories if locked!)
  auditMap.forEach((audit) => {
    if (!audit.category || !audit.brand || audit.brand === "Other") return;
    const catName = audit.category.trim();
    const brandName = audit.brand.trim();
    const catKey = catName.toLowerCase();
    const brandKey = `${catKey}:::${brandName.toLowerCase()}`;

    // Auto-record category only if category policy is unlocked or admin enabled
    if (isRepCategoryAllowed || isAdmin) {
      if (!categoryMap.has(catKey)) {
        categoryMap.set(catKey, {
          id: catName.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
          name: catName,
          unit: audit.unit || "ml",
          defaultSizes: audit.packSize ? [audit.packSize] : [100],
          addedByRep: audit.repName,
          createdAt: audit.createdAt,
        });
      }
    }

    // Auto-record brand & variant
    const existingBrand = brandMap.get(brandKey);
    if (existingBrand) {
      if (audit.variant && !existingBrand.variants.includes(audit.variant.trim())) {
        existingBrand.variants.push(audit.variant.trim());
      }
      if (audit.packSize && !existingBrand.commonSizes.includes(audit.packSize)) {
        existingBrand.commonSizes.push(audit.packSize);
        existingBrand.commonSizes.sort((a, b) => a - b);
      }
    } else {
      brandMap.set(brandKey, {
        brand: brandName,
        category: catName,
        variants: audit.variant ? [audit.variant.trim()] : ["Standard"],
        commonSizes: audit.packSize ? [audit.packSize] : [100],
        typicalMargin: audit.retailerMarginPct ? Math.round(audit.retailerMarginPct) : 20,
        unit: audit.unit || "ml",
        addedByRep: audit.repName,
        createdAt: audit.createdAt,
      });
    }
  });

  const mergedStores = Array.from(storeMap.values());
  const mergedAudits = Array.from(auditMap.values()).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  const mergedCategories = Array.from(categoryMap.values());
  const mergedBrands = Array.from(brandMap.values());

  const updatedData: CentralData = {
    stores: mergedStores,
    audits: mergedAudits,
    customCategories: mergedCategories,
    customBrands: mergedBrands,
    adminPin: current.adminPin,
    allowRepAddCategory: isRepCategoryAllowed,
    repAliases,
    districtAliases,
    deletedAuditIds: current.deletedAuditIds || [],
    deletedStoreIds: current.deletedStoreIds || [],
    deletedReps,
    aiInsights: current.aiInsights || null,
    lastUpdated: new Date().toISOString(),
  };

  await saveCentralDataAsync(updatedData);

  return {
    audits: mergedAudits,
    stores: mergedStores,
    categories: mergedCategories,
    brands: mergedBrands,
    addedAuditsCount,
    addedStoresCount,
    allowRepAddCategory: isRepCategoryAllowed,
    repAliases,
  };
  });
}

export async function migratePhotosToR2Async(batchLimit = 10): Promise<{
  success: boolean;
  movedCount: number;
  failedCount: number;
  remainingInRedis: number;
  done: boolean;
  error?: string;
}> {
  if (!isR2Configured()) {
    return {
      success: false,
      movedCount: 0,
      failedCount: 0,
      remainingInRedis: 0,
      done: false,
      error: "Cloudflare R2 is not configured on the server. Add R2 env variables in Vercel and redeploy.",
    };
  }

  let movedCount = 0;
  let failedCount = 0;

  // 1. Check if CentralData still has any legacy inline photoData and offload them to R2
  await withCloudWriteLock(async () => {
    const current = await getCentralDataAsync(true, true);
    const inlineAudits = current.audits.filter((a) => Boolean(a.photoData));
    if (inlineAudits.length > 0) {
      const slice = inlineAudits.slice(0, batchLimit);
      const migratedIds = new Set<string>();
      await Promise.all(
        slice.map(async (a) => {
          if (!a.photoData) return;
          const ok = await uploadPhotoToR2(a.id, a.photoData);
          if (ok) {
            migratedIds.add(a.id);
            movedCount++;
          } else {
            failedCount++;
          }
        })
      );
      if (migratedIds.size > 0) {
        const cleanedAudits = current.audits.map((a) =>
          migratedIds.has(a.id) ? { ...a, hasPhoto: true, photoData: undefined } : a
        );
        await saveCentralDataAsync({
          ...current,
          audits: cleanedAudits,
          lastUpdated: new Date().toISOString(),
        });
      }
    }
  });

  const creds = getRedisCredentials();
  if (!creds) {
    return {
      success: true,
      movedCount,
      failedCount,
      remainingInRedis: 0,
      done: true,
    };
  }

  // 2. Scan Upstash Redis for remaining fieldintel_photo:* keys
  const keysToMove: string[] = [];
  let cursor = "0";
  const remainingSlots = Math.max(1, batchLimit - movedCount);

  do {
    const res = await fetch(`${creds.url}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${creds.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(["SCAN", cursor, "MATCH", `${PHOTO_PREFIX}*`, "COUNT", "200"]),
      cache: "no-store",
    });
    if (!res.ok) {
      return {
        success: false,
        movedCount,
        failedCount,
        remainingInRedis: keysToMove.length,
        done: false,
        error: `Redis SCAN failed: HTTP ${res.status}`,
      };
    }
    const json = await res.json();
    const result = json?.result;
    if (!Array.isArray(result) || result.length < 2) break;
    cursor = String(result[0]);
    const batchKeys = Array.isArray(result[1]) ? (result[1] as string[]) : [];
    for (const k of batchKeys) {
      if (keysToMove.length < remainingSlots) {
        keysToMove.push(k);
      }
    }
  } while (cursor !== "0" && keysToMove.length < remainingSlots);

  // 3. Move each key's photo from Redis -> R2, then DEL from Redis
  if (keysToMove.length > 0) {
    await Promise.all(
      keysToMove.map(async (redisKey) => {
        const auditId = redisKey.startsWith(PHOTO_PREFIX)
          ? redisKey.slice(PHOTO_PREFIX.length)
          : redisKey;
        try {
          const getRes = await fetch(
            `${creds.url}/get/${encodeURIComponent(redisKey)}`,
            {
              headers: { Authorization: `Bearer ${creds.token}` },
              cache: "no-store",
            }
          );
          if (!getRes.ok) {
            failedCount++;
            return;
          }
          const getJson = await getRes.json();
          const photoData = getJson?.result;
          if (typeof photoData !== "string" || !photoData) {
            // Empty/corrupt key: remove it
            await fetch(`${creds.url}`, {
              method: "POST",
              headers: {
                Authorization: `Bearer ${creds.token}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify(["DEL", redisKey]),
            });
            return;
          }

          const ok = await uploadPhotoToR2(auditId, photoData);
          if (ok) {
            await fetch(`${creds.url}`, {
              method: "POST",
              headers: {
                Authorization: `Bearer ${creds.token}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify(["DEL", redisKey]),
            });
            movedCount++;
          } else {
            failedCount++;
          }
        } catch {
          failedCount++;
        }
      })
    );
  }

  // 4. Quick check whether any fieldintel_photo:* keys remain in Redis
  let remainingInRedis = 0;
  try {
    let checkCursor = "0";
    do {
      const cRes = await fetch(`${creds.url}`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${creds.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(["SCAN", checkCursor, "MATCH", `${PHOTO_PREFIX}*`, "COUNT", "200"]),
        cache: "no-store",
      });
      if (!cRes.ok) break;
      const cJson = await cRes.json();
      const cResult = cJson?.result;
      if (!Array.isArray(cResult) || cResult.length < 2) break;
      checkCursor = String(cResult[0]);
      if (Array.isArray(cResult[1])) {
        remainingInRedis += cResult[1].length;
      }
    } while (checkCursor !== "0");
  } catch {
    // ignore
  }

  return {
    success: true,
    movedCount,
    failedCount,
    remainingInRedis,
    done: remainingInRedis === 0,
  };
}
