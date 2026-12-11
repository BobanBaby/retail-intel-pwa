import crypto from "crypto";

interface R2Config {
  endpoint: string;
  host: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucketName: string;
}

function getR2Config(): R2Config | null {
  const endpoint = (process.env.R2_ENDPOINT || "").trim().replace(/\/+$/, "");
  const accessKeyId = (process.env.R2_ACCESS_KEY_ID || "").trim();
  const secretAccessKey = (process.env.R2_SECRET_ACCESS_KEY || "").trim();
  const bucketName = (process.env.R2_BUCKET_NAME || "").trim();

  if (!endpoint || !accessKeyId || !secretAccessKey || !bucketName) {
    return null;
  }

  try {
    const parsed = new URL(endpoint);
    return {
      endpoint,
      host: parsed.host,
      accessKeyId,
      secretAccessKey,
      bucketName,
    };
  } catch {
    return null;
  }
}

export function isR2Configured(): boolean {
  return getR2Config() !== null;
}

function sha256Hex(data: Buffer | string): string {
  return crypto.createHash("sha256").update(data).digest("hex");
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return crypto.createHmac("sha256", key).update(data, "utf8").digest();
}

function getSignatureKey(secretKey: string, dateStamp: string, region: string, service: string): Buffer {
  const kDate = hmacSha256(`AWS4${secretKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, service);
  return hmacSha256(kService, "aws4_request");
}

async function signedR2Request(
  method: "GET" | "PUT" | "DELETE",
  objectKey: string,
  body?: Buffer,
  contentType?: string
): Promise<Response | null> {
  const cfg = getR2Config();
  if (!cfg) return null;

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const region = "auto";
  const service = "s3";

  const encodedKey = objectKey
    .split("/")
    .map((seg) => encodeURIComponent(seg))
    .join("/");
  const canonicalUri = `/${encodeURIComponent(cfg.bucketName)}/${encodedKey}`;
  const payloadHash = sha256Hex(body ?? "");

  const headersToSign: Record<string, string> = {
    host: cfg.host,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
  };
  if (contentType) {
    headersToSign["content-type"] = contentType;
  }

  const sortedKeys = Object.keys(headersToSign).sort();
  const canonicalHeaders = sortedKeys.map((k) => `${k}:${headersToSign[k]}\n`).join("");
  const signedHeaders = sortedKeys.join(";");

  const canonicalRequest = [
    method,
    canonicalUri,
    "", // empty query string
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join("\n");

  const signingKey = getSignatureKey(cfg.secretAccessKey, dateStamp, region, service);
  const signature = crypto
    .createHmac("sha256", signingKey)
    .update(stringToSign, "utf8")
    .digest("hex");

  const authorization = `AWS4-HMAC-SHA256 Credential=${cfg.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const fetchHeaders: Record<string, string> = {
    Authorization: authorization,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
  };
  if (contentType) {
    fetchHeaders["Content-Type"] = contentType;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 10000);
  try {
    return await fetch(`${cfg.endpoint}${canonicalUri}`, {
      method,
      headers: fetchHeaders,
      body: body ? new Uint8Array(body) : undefined,
      cache: "no-store",
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeoutId);
  }
}

function getPhotoObjectKey(auditId: string): string {
  const safeId = auditId.replace(/[^a-zA-Z0-9_-]/g, "_");
  return `photos/${safeId}`;
}

export async function uploadPhotoToR2(auditId: string, photoDataUrl: string): Promise<boolean> {
  if (!auditId || !photoDataUrl || !isR2Configured()) return false;

  try {
    let contentType = "image/jpeg";
    let base64Part = photoDataUrl;
    const match = photoDataUrl.match(/^data:([^;]+);base64,(.+)$/);
    if (match) {
      contentType = match[1];
      base64Part = match[2];
    }
    const buffer = Buffer.from(base64Part, "base64");
    const res = await signedR2Request("PUT", getPhotoObjectKey(auditId), buffer, contentType);
    if (!res) return false;
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      console.warn(`R2 PUT failed (${res.status}):`, errText);
      return false;
    }
    return true;
  } catch (err) {
    console.warn(`R2 upload error for ${auditId}:`, err);
    return false;
  }
}

export async function getPhotoFromR2(auditId: string): Promise<string | null> {
  if (!auditId || !isR2Configured()) return null;

  try {
    const res = await signedR2Request("GET", getPhotoObjectKey(auditId));
    if (!res || !res.ok) return null;

    const contentType = res.headers.get("content-type") || "image/jpeg";
    const arrBuf = await res.arrayBuffer();
    const base64 = Buffer.from(arrBuf).toString("base64");
    if (!base64) return null;
    return `data:${contentType};base64,${base64}`;
  } catch (err) {
    console.warn(`R2 GET error for ${auditId}:`, err);
    return null;
  }
}

export async function deletePhotoFromR2(auditId: string): Promise<boolean> {
  if (!auditId || !isR2Configured()) return false;

  try {
    const res = await signedR2Request("DELETE", getPhotoObjectKey(auditId));
    return Boolean(res && (res.ok || res.status === 404));
  } catch (err) {
    console.warn(`R2 DELETE error for ${auditId}:`, err);
    return false;
  }
}
