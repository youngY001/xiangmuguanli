import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import logger from '../config/logger';
import { env } from '../config/env';

const UPLOAD_DIR = path.resolve(process.cwd(), 'uploads');

function ensureDir(dir: string): void {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

export function initLocalStorage(): void {
  ensureDir(UPLOAD_DIR);
  logger.info({ dir: UPLOAD_DIR }, '[LocalStorage] 本地文件存储已就绪');
}

export function isLocalStorageAvailable(): boolean {
  try {
    ensureDir(UPLOAD_DIR);
    fs.accessSync(UPLOAD_DIR, fs.constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

export async function uploadToLocal(
  projectId: string,
  fileBuffer: Buffer,
  originalName: string,
  mimeType: string,
): Promise<{ objectKey: string; fileName: string }> {
  ensureDir(path.join(UPLOAD_DIR, projectId));

  const ext = originalName.includes('.') ? originalName.substring(originalName.lastIndexOf('.')) : '';
  const safeName = `${crypto.randomUUID()}${ext}`;
  const objectKey = `local://${projectId}/${safeName}`;
  const filePath = path.join(UPLOAD_DIR, projectId, safeName);

  await fs.promises.writeFile(filePath, fileBuffer);

  logger.info({ filePath, size: fileBuffer.length }, '[LocalStorage] 文件已保存');
  return { objectKey, fileName: safeName };
}

export async function getLocalFileUrl(objectKey: string): Promise<string> {
  const relativePath = objectKey.replace('local://', '');
  const baseUrl = env.internalBaseUrl || '';
  return `${baseUrl}/api/local-files/${relativePath}`;
}

export async function getLocalFilePreviewUrl(objectKey: string): Promise<string> {
  return getLocalFileUrl(objectKey);
}

export async function deleteLocalFile(objectKey: string): Promise<void> {
  if (!objectKey.startsWith('local://')) return;

  const relativePath = objectKey.replace('local://', '');
  const filePath = path.join(UPLOAD_DIR, relativePath);

  try {
    await fs.promises.access(filePath, fs.constants.F_OK);
    await fs.promises.unlink(filePath);
    logger.info({ filePath }, '[LocalStorage] 文件已删除');
  } catch (err: any) {
    if (err.code !== 'ENOENT') throw err;
    logger.warn({ filePath }, '[LocalStorage] 文件不存在，跳过删除');
  }
}

export function getLocalFilePath(objectKey: string): string {
  const relativePath = objectKey.replace('local://', '');
  return path.join(UPLOAD_DIR, relativePath);
}

export function isLocalObjectKey(objectKey: string): boolean {
  return objectKey.startsWith('local://');
}
