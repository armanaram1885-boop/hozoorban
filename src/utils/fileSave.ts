import { Capacitor, registerPlugin } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

export type ExportActionMode = 'picker' | 'documents' | 'share';

interface SaveDocumentPluginInterface {
  saveDocument(options: {
    filename: string;
    mimeType: string;
    data: string;
  }): Promise<{ cancelled: boolean; uri?: string; filename?: string }>;
}

const SaveDocument = registerPlugin<SaveDocumentPluginInterface>('SaveDocument');

export interface SaveActionResult {
  status: 'saved' | 'cancelled';
  locationLabel?: string;
}

export type PickerStartIn =
  | 'desktop'
  | 'documents'
  | 'downloads'
  | 'music'
  | 'pictures'
  | 'videos';

const LAST_BACKUP_META_KEY = 'hozorban_last_backup_meta';
const ANDROID_BACKUP_FOLDER = 'Hozorban';

export interface LastBackupMeta {
  locationType: 'DOCUMENTS' | 'EXTERNAL' | 'PICKER' | 'DOWNLOAD';
  folderLabel: string;
  path: string;
  filename: string;
  savedAt: number;
}

export interface SavedAndroidBackupFile {
  name: string;
  path: string;
  directory: 'DOCUMENTS' | 'EXTERNAL';
  folderLabel: string;
  size: number;
  mtime: number;
  uri: string;
}

export function sanitizeFilename(name: string): string {
  return name.replace(/[:\\/*?"<>|]+/g, '-').trim() || 'hozorban-file';
}

export function uint8ArrayToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToUtf8(base64: string): string {
  const clean = base64.replace(/^data:[^;]+;base64,/, '').replace(/\s+/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder('utf-8').decode(bytes);
}

export function utf8ToBytes(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

export function recordLastBackupMeta(meta: LastBackupMeta): void {
  try {
    localStorage.setItem(LAST_BACKUP_META_KEY, JSON.stringify(meta));
  } catch {
    // Ignore storage quota errors
  }
}

export function getLastBackupMeta(): LastBackupMeta | null {
  try {
    const raw = localStorage.getItem(LAST_BACKUP_META_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LastBackupMeta>;
    if (
      !parsed ||
      typeof parsed.filename !== 'string' ||
      typeof parsed.folderLabel !== 'string' ||
      typeof parsed.path !== 'string'
    ) {
      return null;
    }
    return {
      locationType:
        parsed.locationType === 'DOCUMENTS' ||
        parsed.locationType === 'EXTERNAL' ||
        parsed.locationType === 'PICKER' ||
        parsed.locationType === 'DOWNLOAD'
          ? parsed.locationType
          : 'DOCUMENTS',
      folderLabel: parsed.folderLabel,
      path: parsed.path,
      filename: parsed.filename,
      savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : 0,
    };
  } catch {
    return null;
  }
}

interface SaveFilePickerHandle {
  name?: string;
  createWritable: () => Promise<{
    write: (data: Blob) => Promise<void>;
    close: () => Promise<void>;
  }>;
}

type ShowSaveFilePickerFn = (options?: {
  id?: string;
  startIn?: PickerStartIn;
  suggestedName?: string;
  excludeAcceptAllOption?: boolean;
  types?: Array<{
    description?: string;
    accept: Record<string, string[]>;
  }>;
}) => Promise<SaveFilePickerHandle>;

interface OpenFilePickerHandle {
  getFile: () => Promise<File>;
}

type ShowOpenFilePickerFn = (options?: {
  id?: string;
  startIn?: PickerStartIn;
  multiple?: boolean;
  types?: Array<{
    description?: string;
    accept: Record<string, string[]>;
  }>;
}) => Promise<OpenFilePickerHandle[]>;

export async function shareBinaryFile(options: {
  filename: string;
  bytes: Uint8Array;
  mimeType: string;
  dialogTitle: string;
}): Promise<'saved' | 'cancelled'> {
  const safeName = sanitizeFilename(options.filename);
  if (Capacitor.isNativePlatform()) {
    const writeRes = await Filesystem.writeFile({
      path: safeName,
      data: uint8ArrayToBase64(options.bytes),
      directory: Directory.Cache,
    });
    try {
      await Share.share({
        title: safeName,
        files: [writeRes.uri],
        dialogTitle: options.dialogTitle,
      });
      return 'saved';
    } catch (err) {
      const msg = err instanceof Error ? err.message.toLowerCase() : '';
      if (msg.includes('cancel')) {
        return 'cancelled';
      }
      throw err;
    }
  }

  // Web Share API with files if available, otherwise fallback to download
  const file =
    typeof File === 'function'
      ? new File([options.bytes.slice().buffer], safeName, { type: options.mimeType })
      : null;
  if (
    file &&
    typeof navigator !== 'undefined' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] }) &&
    typeof navigator.share === 'function'
  ) {
    try {
      await navigator.share({ title: safeName, files: [file] });
      return 'saved';
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return 'cancelled';
      }
    }
  }

  const blob = new Blob([options.bytes.slice().buffer], { type: options.mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return 'saved';
}

export async function saveBinaryWithMode(options: {
  mode: ExportActionMode;
  filename: string;
  bytes: Uint8Array;
  mimeType: string;
  extension: string;
  description: string;
  dialogTitle: string;
  pickerId?: string;
  startIn?: PickerStartIn;
  trackAsBackup?: boolean;
}): Promise<SaveActionResult> {
  if (options.mode === 'share') {
    const status = await shareBinaryFile({
      filename: options.filename,
      bytes: options.bytes,
      mimeType: options.mimeType,
      dialogTitle: options.dialogTitle,
    });
    return { status, locationLabel: 'اشتراک‌گذاری' };
  }

  if (options.mode === 'documents' && Capacitor.isNativePlatform()) {
    const savedPath = await saveBinaryToAndroidDocuments(options.filename, options.bytes, {
      trackAsBackup: options.trackAsBackup,
    });
    return { status: 'saved', locationLabel: savedPath };
  }

  const status = await saveBinaryWithLocationChoice(options);
  return {
    status,
    locationLabel: status === 'saved' ? 'محل انتخابی حافظه دستگاه' : undefined,
  };
}

export async function saveBinaryWithLocationChoice(options: {
  filename: string;
  bytes: Uint8Array;
  mimeType: string;
  extension: string;
  description: string;
  dialogTitle: string;
  pickerId?: string;
  startIn?: PickerStartIn;
  trackAsBackup?: boolean;
}): Promise<'saved' | 'cancelled'> {
  const safeName = sanitizeFilename(options.filename);
  const baseMime = options.mimeType.split(';')[0];

  if (Capacitor.isNativePlatform()) {
    if (Capacitor.isPluginAvailable('SaveDocument')) {
      try {
        const res = await SaveDocument.saveDocument({
          filename: safeName,
          mimeType: baseMime || '*/*',
          data: uint8ArrayToBase64(options.bytes),
        });
        if (res.cancelled) {
          return 'cancelled';
        }
        if (options.trackAsBackup) {
          recordLastBackupMeta({
            locationType: 'PICKER',
            folderLabel: 'مسیر انتخابی حافظه گوشی',
            path: res.uri ?? safeName,
            filename: res.filename ?? safeName,
            savedAt: Date.now(),
          });
        }
        return 'saved';
      } catch {
        // Fallback to Android Documents/Hozorban folder below
      }
    }

    await saveBinaryToAndroidDocuments(safeName, options.bytes, {
      trackAsBackup: options.trackAsBackup,
    });
    return 'saved';
  }

  const picker = (window as unknown as { showSaveFilePicker?: ShowSaveFilePickerFn })
    .showSaveFilePicker;
  if (typeof picker === 'function') {
    try {
      let handle: SaveFilePickerHandle;
      try {
        handle = await picker({
          id: options.pickerId,
          startIn: options.startIn,
          suggestedName: safeName,
          excludeAcceptAllOption: true,
          types: [
            {
              description: options.description,
              accept: { [baseMime]: [`.${options.extension}`] },
            },
          ],
        });
      } catch (innerErr) {
        if (innerErr instanceof TypeError && (options.pickerId || options.startIn)) {
          handle = await picker({
            suggestedName: safeName,
            types: [
              {
                description: options.description,
                accept: { [baseMime]: [`.${options.extension}`] },
              },
            ],
          });
        } else {
          throw innerErr;
        }
      }
      const writable = await handle.createWritable();
      await writable.write(new Blob([options.bytes.slice().buffer], { type: options.mimeType }));
      await writable.close();
      if (options.trackAsBackup) {
        const pickedName = handle.name?.trim() || safeName;
        recordLastBackupMeta({
          locationType: 'PICKER',
          folderLabel: 'مسیر انتخابی ذخیره‌سازی',
          path: pickedName,
          filename: pickedName,
          savedAt: Date.now(),
        });
      }
      return 'saved';
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return 'cancelled';
      }
      // Fall back to regular download if blocked by iframe/permissions
    }
  }

  const blob = new Blob([options.bytes.slice().buffer], { type: options.mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);

  if (options.trackAsBackup) {
    recordLastBackupMeta({
      locationType: 'DOWNLOAD',
      folderLabel: 'پوشه دانلود مرورگر',
      path: safeName,
      filename: safeName,
      savedAt: Date.now(),
    });
  }
  return 'saved';
}

export async function openTextFileWithSameLocation(options: {
  pickerId?: string;
  startIn?: PickerStartIn;
  extension: string;
  mimeType: string;
  description: string;
}): Promise<
  | { status: 'picked'; text: string; filename: string }
  | { status: 'cancelled' }
  | { status: 'fallback' }
> {
  const picker = (window as unknown as { showOpenFilePicker?: ShowOpenFilePickerFn })
    .showOpenFilePicker;
  if (typeof picker !== 'function') {
    return { status: 'fallback' };
  }

  const baseMime = options.mimeType.split(';')[0];
  try {
    let handles: OpenFilePickerHandle[];
    try {
      handles = await picker({
        id: options.pickerId,
        startIn: options.startIn,
        multiple: false,
        types: [
          {
            description: options.description,
            accept: { [baseMime]: [`.${options.extension}`] },
          },
        ],
      });
    } catch (innerErr) {
      if (innerErr instanceof TypeError && (options.pickerId || options.startIn)) {
        handles = await picker({
          multiple: false,
          types: [
            {
              description: options.description,
              accept: { [baseMime]: [`.${options.extension}`] },
            },
          ],
        });
      } else {
        throw innerErr;
      }
    }

    const handle = handles?.[0];
    if (!handle) {
      return { status: 'cancelled' };
    }
    const file = await handle.getFile();
    const text = await file.text();
    return { status: 'picked', text, filename: file.name };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { status: 'cancelled' };
    }
    return { status: 'fallback' };
  }
}

export async function saveBinaryToAndroidDocuments(
  filename: string,
  bytes: Uint8Array,
  options?: { trackAsBackup?: boolean },
): Promise<string> {
  const safeName = sanitizeFilename(filename);
  const base64 = uint8ArrayToBase64(bytes);
  const relPath = `${ANDROID_BACKUP_FOLDER}/${safeName}`;

  try {
    await Filesystem.writeFile({
      path: relPath,
      data: base64,
      directory: Directory.Documents,
      recursive: true,
    });
    if (options?.trackAsBackup) {
      recordLastBackupMeta({
        locationType: 'DOCUMENTS',
        folderLabel: `Documents/${ANDROID_BACKUP_FOLDER}`,
        path: relPath,
        filename: safeName,
        savedAt: Date.now(),
      });
    }
    return `Documents/${ANDROID_BACKUP_FOLDER}/${safeName}`;
  } catch {
    await Filesystem.writeFile({
      path: relPath,
      data: base64,
      directory: Directory.External,
      recursive: true,
    });
    if (options?.trackAsBackup) {
      recordLastBackupMeta({
        locationType: 'EXTERNAL',
        folderLabel: `پوشه برنامه/${ANDROID_BACKUP_FOLDER}`,
        path: relPath,
        filename: safeName,
        savedAt: Date.now(),
      });
    }
    return `پوشه برنامه/${ANDROID_BACKUP_FOLDER}/${safeName}`;
  }
}

async function readFolderJsonBackups(
  dirKey: 'DOCUMENTS' | 'EXTERNAL',
  directory: Directory,
  folderLabel: string,
): Promise<SavedAndroidBackupFile[]> {
  try {
    const res = await Filesystem.readdir({
      path: ANDROID_BACKUP_FOLDER,
      directory,
    });
    return (res.files ?? [])
      .filter((f) => f.type === 'file' && f.name.toLowerCase().endsWith('.json'))
      .map((f) => ({
        name: f.name,
        path: `${ANDROID_BACKUP_FOLDER}/${f.name}`,
        directory: dirKey,
        folderLabel,
        size: Number.isFinite(f.size) ? f.size : 0,
        mtime: Number.isFinite(f.mtime) ? f.mtime : f.ctime ?? 0,
        uri: f.uri,
      }));
  } catch (err) {
    const msg = err instanceof Error ? err.message.toLowerCase() : '';
    if (dirKey === 'DOCUMENTS' && msg.includes('permission')) {
      try {
        await Filesystem.requestPermissions();
        const retry = await Filesystem.readdir({
          path: ANDROID_BACKUP_FOLDER,
          directory,
        });
        return (retry.files ?? [])
          .filter((f) => f.type === 'file' && f.name.toLowerCase().endsWith('.json'))
          .map((f) => ({
            name: f.name,
            path: `${ANDROID_BACKUP_FOLDER}/${f.name}`,
            directory: dirKey,
            folderLabel,
            size: Number.isFinite(f.size) ? f.size : 0,
            mtime: Number.isFinite(f.mtime) ? f.mtime : f.ctime ?? 0,
            uri: f.uri,
          }));
      } catch {
        return [];
      }
    }
    return [];
  }
}

export async function listAndroidBackupFiles(): Promise<SavedAndroidBackupFile[]> {
  if (!Capacitor.isNativePlatform()) {
    return [];
  }

  const [docsFiles, externalFiles] = await Promise.all([
    readFolderJsonBackups(
      'DOCUMENTS',
      Directory.Documents,
      `Documents/${ANDROID_BACKUP_FOLDER}`,
    ),
    readFolderJsonBackups(
      'EXTERNAL',
      Directory.External,
      `پوشه برنامه/${ANDROID_BACKUP_FOLDER}`,
    ),
  ]);

  const merged = [...docsFiles, ...externalFiles];

  // Ensure the last recorded backup file is included even if readdir missed it
  const lastMeta = getLastBackupMeta();
  if (
    lastMeta &&
    (lastMeta.locationType === 'DOCUMENTS' || lastMeta.locationType === 'EXTERNAL')
  ) {
    const dirKey = lastMeta.locationType;
    const alreadyListed = merged.some(
      (item) => item.directory === dirKey && item.name === lastMeta.filename,
    );
    if (!alreadyListed) {
      try {
        const dir = dirKey === 'DOCUMENTS' ? Directory.Documents : Directory.External;
        const stat = await Filesystem.stat({
          path: lastMeta.path,
          directory: dir,
        });
        merged.push({
          name: stat.name || lastMeta.filename,
          path: lastMeta.path,
          directory: dirKey,
          folderLabel: lastMeta.folderLabel,
          size: Number.isFinite(stat.size) ? stat.size : 0,
          mtime: Number.isFinite(stat.mtime) ? stat.mtime : lastMeta.savedAt,
          uri: stat.uri,
        });
      } catch {
        // File no longer exists
      }
    }
  }

  return merged.sort((a, b) => {
    if (b.mtime !== a.mtime) return b.mtime - a.mtime;
    return b.name.localeCompare(a.name);
  });
}

export async function readAndroidBackupText(
  file: Pick<SavedAndroidBackupFile, 'path' | 'directory'>,
): Promise<string> {
  const directory =
    file.directory === 'DOCUMENTS' ? Directory.Documents : Directory.External;

  try {
    const res = await Filesystem.readFile({
      path: file.path,
      directory,
      encoding: Encoding.UTF8,
    });
    if (typeof res.data === 'string') {
      return res.data;
    }
    return await res.data.text();
  } catch {
    const raw = await Filesystem.readFile({
      path: file.path,
      directory,
    });
    if (typeof raw.data === 'string') {
      return base64ToUtf8(raw.data);
    }
    return await raw.data.text();
  }
}
