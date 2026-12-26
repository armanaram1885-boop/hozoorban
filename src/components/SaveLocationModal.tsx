import React, { useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Download, FolderOpen, Loader2, Share2 } from 'lucide-react';
import { formatFileSize } from '../utils/fileDb';
import {
  type ExportActionMode,
  type PickerStartIn,
  saveBinaryWithMode,
} from '../utils/fileSave';
import { ModalDialog } from './CommonUI';

export interface PendingExportFile {
  filename: string;
  bytes: Uint8Array;
  mimeType: string;
  extension: string;
  description: string;
  dialogTitle: string;
  successNote: string;
  pickerId?: string;
  startIn?: PickerStartIn;
}

interface SaveLocationModalProps {
  file: PendingExportFile | null;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

export const SaveLocationModal: React.FC<SaveLocationModalProps> = ({
  file,
  onClose,
  onNotify,
}) => {
  const [saving, setSaving] = useState(false);

  const runSave = async (mode: ExportActionMode) => {
    if (!file || saving) return;
    setSaving(true);
    try {
      const res = await saveBinaryWithMode({
        mode,
        filename: file.filename,
        bytes: file.bytes,
        mimeType: file.mimeType,
        extension: file.extension,
        description: file.description,
        dialogTitle: file.dialogTitle,
        pickerId: file.pickerId ?? 'estadyar-export',
        startIn: file.startIn ?? 'documents',
        trackAsBackup: false,
      });
      if (res.status === 'saved') {
        const where = res.locationLabel ? ` در «${res.locationLabel}»` : '';
        onNotify(`${file.successNote}${where} ذخیره شد.`);
        onClose();
      }
    } catch (err) {
      onNotify(
        err instanceof Error
          ? `ذخیره فایل ناموفق بود: ${err.message}`
          : 'ذخیره فایل ناموفق بود.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalDialog
      open={file !== null}
      onClose={() => {
        if (!saving) onClose();
      }}
      title="انتخاب محل ذخیره فایل"
      actions={
        <button
          type="button"
          disabled={saving}
          onClick={onClose}
          className="px-4 py-2 rounded-xl text-[14px] font-medium text-slate-600 dark:text-slate-300 hover:bg-black/5 cursor-pointer"
        >
          انصراف
        </button>
      }
    >
      {file && (
        <div className="flex flex-col gap-3">
          <div className="rounded-xl bg-[#F8FAFC] dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 px-3 py-2.5 flex items-center justify-between gap-2 text-[12.5px]">
            <span dir="ltr" className="font-bold text-[#0F172A] dark:text-slate-100 truncate">
              {file.filename}
            </span>
            <span className="text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
              {formatFileSize(file.bytes.byteLength)}
            </span>
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={() => void runSave('picker')}
            className="w-full h-[46px] rounded-xl bg-[var(--hb-primary)] hover:bg-[var(--hb-primary-dark)] text-white text-[13.5px] font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 transition"
          >
            {saving ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <FolderOpen className="w-4 h-4 shrink-0" />
            )}
            <span>انتخاب پوشه / محل ذخیره</span>
          </button>

          {Capacitor.isNativePlatform() && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void runSave('documents')}
              className="w-full h-[44px] rounded-xl bg-[var(--hb-soft)] hover:bg-[var(--hb-soft-2)] border border-[var(--hb-soft-border)] text-[var(--hb-primary-text)] text-[13px] font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 transition"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>ذخیره در پوشه Documents / Hozorban</span>
            </button>
          )}

          <button
            type="button"
            disabled={saving}
            onClick={() => void runSave('share')}
            className="w-full h-[44px] rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-[#0F172A] dark:text-slate-100 text-[13px] font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 transition"
          >
            <Share2 className="w-4 h-4 text-[var(--hb-primary)] shrink-0" />
            <span>اشتراک‌گذاری / ارسال فایل</span>
          </button>
        </div>
      )}
    </ModalDialog>
  );
};
