import * as Minio from 'minio';
import { env } from '../config/env';
import logger from '../config/logger';
import crypto from 'crypto';

let minioClient: Minio.Client | null = null;
let minioAvailable = false;
let bucketName = '';

/**
 * 初始化 MinIO 客户端并确保 bucket 存在
 * 如果 MinIO 不可用，不抛出错误，而是标记为不可用（优雅降级）
 */
export async function initMinio(): Promise<void> {
  try {
    const { endpoint, port, accessKey, secretKey, bucket } = env.minio;
    bucketName = bucket;

    minioClient = new Minio.Client({
      endPoint: endpoint,
      port,
      useSSL: false,
      accessKey,
      secretKey,
    });

    // 测试连接
    const bucketExists = await minioClient.bucketExists(bucket);
    if (!bucketExists) {
      await minioClient.makeBucket(bucket, '');
      logger.info({ bucket }, `[MinIO] Bucket "${bucket}" 已创建`);
    }

    minioAvailable = true;
    logger.info({ endpoint, port, bucket }, '[MinIO] 连接成功');
  } catch (error: any) {
    logger.warn({ err: error }, `[MinIO] 初始化失败，文件上传功能不可用: ${error.message}`);
    minioAvailable = false;
    minioClient = null;
  }
}

/**
 * 上传文件到 MinIO
 * 路径格式：{projectId}/{uuid}-{originalName}
 */
export async function uploadFile(
  projectId: string,
  fileBuffer: Buffer,
  originalName: string,
  mimeType: string,
): Promise<{ objectKey: string; fileName: string }> {
  if (!minioAvailable || !minioClient) {
    throw new Error('MinIO 服务不可用');
  }

  const ext = originalName.includes('.') ? originalName.substring(originalName.lastIndexOf('.')) : '';
  const safeName = `${crypto.randomUUID()}${ext}`;
  const objectKey = `${projectId}/${safeName}`;

  await minioClient.putObject(bucketName, objectKey, fileBuffer, fileBuffer.length, {
    'Content-Type': mimeType,
  });

  return { objectKey, fileName: safeName };
}

/**
 * 生成预签名下载 URL（有效期 1 小时）
 */
export async function getFileUrl(objectKey: string): Promise<string> {
  if (!minioAvailable || !minioClient) {
    throw new Error('MinIO 服务不可用');
  }

  return await minioClient.presignedGetObject(bucketName, objectKey, 60 * 60); // 1 小时
}

/**
 * 生成预签名预览 URL（强制浏览器内联显示，不下载）
 * 对图片/PDF/文本等文件类型有效
 */
export async function getFilePreviewUrl(objectKey: string, mimeType: string): Promise<string> {
  if (!minioAvailable || !minioClient) {
    throw new Error('MinIO 服务不可用');
  }

  const inlineTypes = [
    'image/', 'video/', 'audio/', 'application/pdf',
    'text/', 'application/json', 'application/xml',
  ];

  const isInline = inlineTypes.some((t) => mimeType.startsWith(t));

  const params: Record<string, string> = {};
  if (isInline) {
    params['response-content-disposition'] = 'inline';
    // 对文本类文件指定 UTF-8 编码以确保正确渲染
    if (mimeType.startsWith('text/') || mimeType === 'application/json' || mimeType === 'application/xml') {
      params['response-content-type'] = `${mimeType}; charset=utf-8`;
    }
  }

  if (Object.keys(params).length > 0) {
    return await minioClient.presignedGetObject(bucketName, objectKey, 60 * 60, params);
  }
  return await minioClient.presignedGetObject(bucketName, objectKey, 60 * 60);
}

/**
 * 删除 MinIO 中的文件
 */
export async function deleteFile(objectKey: string): Promise<void> {
  if (!minioAvailable || !minioClient) {
    throw new Error('MinIO 服务不可用');
  }

  await minioClient.removeObject(bucketName, objectKey);
}

/**
 * 检查 MinIO 是否可用
 */
export function isMinioAvailable(): boolean {
  return minioAvailable;
}

export function getStorageMode(): 'minio' | 'local' {
  return minioAvailable ? 'minio' : 'local';
}