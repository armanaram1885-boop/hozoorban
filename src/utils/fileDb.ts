import type { StoredFileMeta } from '../types';

const DB_NAME = 'ostadyar_files_db';
const DB_VERSION = 1;
const STORE_NAME = 'attachments';

interface StoredFileRecord extends StoredFileMeta {
  data: ArrayBuffer;
  createdAt: number;
}

function openFileDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('ذخیره‌سازی فایل در این مرورگر پشتیبانی نمی‌شود.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('خطا در باز کردن پایگاه فایل‌ها'));
  });
}

export function createFileId(prefix = 'file'): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export async function saveAttachmentFile(
  file: File,
  prefix = 'att',
): Promise<StoredFileMeta> {
  const maxBytes = 20 * 1024 * 1024;
  if (file.size > maxBytes) {
    throw new Error('حجم فایل نباید بیشتر از ۲۰ مگابایت باشد.');
  }
  const data = await file.arrayBuffer();
  const meta: StoredFileMeta = {
    id: createFileId(prefix),
    name: file.name || 'file',
    mimeType: file.type || 'application/octet-stream',
    size: file.size,
  };
  const record: StoredFileRecord = {
    ...meta,
    data,
    createdAt: Date.now(),
  };
  const db = await openFileDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('خطا در ذخیره فایل'));
  });
  db.close();
  return meta;
}

export async function getAttachmentRecord(id: string): Promise<StoredFileRecord | null> {
  const db = await openFileDb();
  const record = await new Promise<StoredFileRecord | null>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(id);
    req.onsuccess = () => resolve((req.result as StoredFileRecord | undefined) ?? null);
    req.onerror = () => reject(req.error ?? new Error('خطا در خواندن فایل'));
  });
  db.close();
  return record;
}

export async function deleteAttachmentFile(id: string): Promise<void> {
  try {
    const db = await openFileDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('خطا در حذف فایل'));
    });
    db.close();
  } catch {
    // Non-fatal cleanup error
  }
}

export async function downloadAttachmentFile(meta: StoredFileMeta): Promise<boolean> {
  const record = await getAttachmentRecord(meta.id);
  if (!record) return false;
  const blob = new Blob([record.data], { type: record.mimeType || 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = record.name || meta.name;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  return true;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '۰ بایت';
  if (bytes < 1024) return `${Math.round(bytes)} بایت`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} کیلوبایت`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} مگابایت`;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToArrayBuffer(b64: string): ArrayBuffer {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

export async function exportAllAttachmentsAsBase64(): Promise<
  Array<{
    id: string;
    name: string;
    mimeType: string;
    size: number;
    base64: string;
    createdAt?: number;
  }>
> {
  try {
    const db = await openFileDb();
    const records = await new Promise<StoredFileRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as StoredFileRecord[] | undefined) ?? []);
      req.onerror = () => reject(req.error ?? new Error('خطا در خواندن فایل‌های پیوست'));
    });
    db.close();
    return records.map((r) => ({
      id: r.id,
      name: r.name,
      mimeType: r.mimeType,
      size: r.size,
      createdAt: r.createdAt,
      base64: arrayBufferToBase64(r.data),
    }));
  } catch {
    return [];
  }
}

export async function importAttachmentsFromBase64(
  items: Array<{
    id: string;
    name: string;
    mimeType: string;
    size: number;
    base64: string;
    createdAt?: number;
  }>,
): Promise<number> {
  if (!Array.isArray(items) || items.length === 0) return 0;
  try {
    const db = await openFileDb();
    let imported = 0;
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      for (const item of items) {
        if (!item?.id || !item?.base64) continue;
        try {
          const data = base64ToArrayBuffer(item.base64);
          store.put({
            id: item.id,
            name: item.name || 'file',
            mimeType: item.mimeType || 'application/octet-stream',
            size: item.size || data.byteLength,
            data,
            createdAt: item.createdAt ?? Date.now(),
          } satisfies StoredFileRecord);
          imported += 1;
        } catch {
          // Skip malformed record
        }
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('خطا در بازیابی فایل‌های پیوست'));
    });
    db.close();
    return imported;
  } catch {
    return 0;
  }
}

