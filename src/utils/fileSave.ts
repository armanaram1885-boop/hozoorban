import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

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

export function utf8ToBytes(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

interface SaveFilePickerHandle {
  createWritable: () => Promise<{
    write: (data: Blob) => Promise<void>;
    close: () => Promise<void>;
  }>;
}

type ShowSaveFilePickerFn = (options?: {
  suggestedName?: string;
  types?: Array<{
    description?: string;
    accept: Record<string, string[]>;
  }>;
}) => Promise<SaveFilePickerHandle>;

export async function saveBinaryWithLocationChoice(options: {
  filename: string;
  bytes: Uint8Array;
  mimeType: string;
  extension: string;
  description: string;
  dialogTitle: string;
}): Promise<'saved' | 'cancelled'> {
  const safeName = sanitizeFilename(options.filename);
  const baseMime = options.mimeType.split(';')[0];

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

  const picker = (window as unknown as { showSaveFilePicker?: ShowSaveFilePickerFn })
    .showSaveFilePicker;
  if (typeof picker === 'function') {
    try {
      const handle = await picker({
        suggestedName: safeName,
        types: [
          {
            description: options.description,
            accept: { [baseMime]: [`.${options.extension}`] },
          },
        ],
      });
      const writable = await handle.createWritable();
      await writable.write(new Blob([options.bytes.slice().buffer], { type: options.mimeType }));
      await writable.close();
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
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return 'saved';
}

export async function saveBinaryToAndroidDocuments(
  filename: string,
  bytes: Uint8Array,
): Promise<string> {
  const safeName = sanitizeFilename(filename);
  const base64 = uint8ArrayToBase64(bytes);
  try {
    await Filesystem.writeFile({
      path: `Hozorban/${safeName}`,
      data: base64,
      directory: Directory.Documents,
      recursive: true,
    });
    return `Documents/Hozorban/${safeName}`;
  } catch {
    await Filesystem.writeFile({
      path: `Hozorban/${safeName}`,
      data: base64,
      directory: Directory.External,
      recursive: true,
    });
    return `پوشه برنامه/Hozorban/${safeName}`;
  }
}
