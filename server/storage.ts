// File storage — local disk (dev) or AWS S3 (production)
// Falls back to local disk when S3 credentials are not configured.

import { randomUUID } from "crypto";
import { writeFile, mkdir, unlink } from "fs/promises";
import { existsSync } from "fs";
import path from "path";
import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const UPLOADS_DIR =
  process.env.UPLOADS_PATH || path.join(process.cwd(), "uploads");

let _s3Client: S3Client | null = null;

function getS3Client(): S3Client {
  if (!_s3Client) {
    const region = process.env.AWS_REGION || "us-east-2";
    _s3Client = new S3Client({
      region,
      followRegionRedirects: true,
      credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
      },
    });
  }
  return _s3Client;
}

export function isS3Configured(): boolean {
  return !!(
    process.env.AWS_ACCESS_KEY_ID &&
    process.env.AWS_SECRET_ACCESS_KEY &&
    process.env.S3_BUCKET_NAME
  );
}

function s3Bucket(): string {
  return process.env.S3_BUCKET_NAME!;
}

function s3Region(): string {
  return process.env.AWS_REGION || "us-east-1";
}

function ensureUploadsDir() {
  if (!existsSync(UPLOADS_DIR)) {
    mkdir(UPLOADS_DIR, { recursive: true }).catch(err =>
      console.warn("[Storage] Failed to create uploads directory:", err)
    );
  }
}

function normalizeKey(relKey: string): string {
  return relKey.replace(/^(\.\.\/|\/)+/, "").replace(/\/\.\.\//g, "/");
}

function appendHashSuffix(relKey: string): string {
  const hash = randomUUID().replace(/-/g, "").slice(0, 8);
  const lastDot = relKey.lastIndexOf(".");
  if (lastDot === -1) return `${relKey}_${hash}`;
  return `${relKey.slice(0, lastDot)}_${hash}${relKey.slice(lastDot)}`;
}

function getExtensionFromMime(mime: string): string {
  const map: Record<string, string> = {
    "image/jpeg": ".jpg",
    "image/jpg": ".jpg",
    "image/png": ".png",
    "image/gif": ".gif",
    "image/webp": ".webp",
    "application/pdf": ".pdf",
    "application/msword": ".doc",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
      ".docx",
    "application/vnd.ms-excel": ".xls",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":
      ".xlsx",
    "text/plain": ".txt",
    "text/csv": ".csv",
    "application/rtf": ".rtf",
    "application/vnd.oasis.opendocument.text": ".odt",
  };
  return map[mime] || "";
}

export async function storagePut(
  relKey: string,
  data: Buffer | Uint8Array | string,
  contentType = "application/octet-stream"
): Promise<{ key: string; url: string }> {
  let normalizedKey = normalizeKey(relKey);

  const ext = getExtensionFromMime(contentType);
  if (ext && !normalizedKey.toLowerCase().endsWith(ext)) {
    if (!normalizedKey.includes(".")) {
      normalizedKey += ext;
    }
  }

  const keyWithHash = appendHashSuffix(normalizedKey);

  if (isS3Configured()) {
    const command = new PutObjectCommand({
      Bucket: s3Bucket(),
      Key: keyWithHash,
      Body: data,
      ContentType: contentType,
    });
    await getS3Client().send(command);
    const url = `https://${s3Bucket()}.s3.${s3Region()}.amazonaws.com/${keyWithHash}`;
    return { key: keyWithHash, url };
  }

  ensureUploadsDir();

  const filePath = path.resolve(UPLOADS_DIR, keyWithHash);

  if (!filePath.startsWith(UPLOADS_DIR)) {
    throw new Error("Invalid storage key: path traversal detected");
  }

  const fileDir = path.dirname(filePath);

  if (!existsSync(fileDir)) {
    await mkdir(fileDir, { recursive: true });
  }

  const buffer = Buffer.from(data as any);
  await writeFile(filePath, buffer);

  return { key: keyWithHash, url: `/uploads/${keyWithHash}` };
}

export async function storageGet(
  relKey: string
): Promise<{ key: string; url: string }> {
  const key = normalizeKey(relKey);
  if (isS3Configured()) {
    const url = `https://${s3Bucket()}.s3.${s3Region()}.amazonaws.com/${key}`;
    return { key, url };
  }
  return { key, url: `/uploads/${key}` };
}

export async function storageGetSignedUrl(relKey: string): Promise<string> {
  const key = normalizeKey(relKey);
  if (isS3Configured()) {
    const command = new GetObjectCommand({
      Bucket: s3Bucket(),
      Key: key,
    });
    return await getSignedUrl(getS3Client(), command, { expiresIn: 3600 });
  }
  return `/uploads/${key}`;
}

export async function storageDelete(relKey: string): Promise<void> {
  const key = normalizeKey(relKey);

  if (isS3Configured()) {
    try {
      const command = new DeleteObjectCommand({
        Bucket: s3Bucket(),
        Key: key,
      });
      await getS3Client().send(command);
    } catch (error) {
      console.error(`[Storage] Failed to delete S3 object ${relKey}:`, error);
    }
    return;
  }

  const filePath = path.resolve(UPLOADS_DIR, key);

  if (!filePath.startsWith(UPLOADS_DIR)) {
    throw new Error("Invalid storage key: path traversal detected");
  }

  try {
    if (existsSync(filePath)) {
      await unlink(filePath);
    }
  } catch (error) {
    console.error(`[Storage] Failed to delete ${relKey}:`, error);
  }
}

export function getUploadsDir() {
  return UPLOADS_DIR;
}
