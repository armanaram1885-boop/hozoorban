import React, { useState } from 'react';
import { Download, Smartphone } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { ModalDialog } from './CommonUI';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#DCE4FF] hover:bg-[#ced9ff] text-[#1D2B4F] text-[12px] font-semibold cursor-pointer transition"
      >
        <Download className="w-3.5 h-3.5" />
        <span>نصب برنامه</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#DCE4FF] hover:bg-[#ced9ff] text-[#1D2B4F] text-[12px] font-semibold cursor-pointer transition"
        >
          <Smartphone className="w-3.5 h-3.5" />
          <span>نصب</span>
        </button>

        <ModalDialog
          open={showIOSGuide}
          onClose={() => setShowIOSGuide(false)}
          title="نصب حضوربان روی آیفون و آیپد"
          actions={
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="px-4 py-2 rounded-xl text-[14px] font-semibold text-[#1E7E52] hover:bg-[#DFF3EA] cursor-pointer"
            >
              متوجه شدم
            </button>
          }
        >
          <p className="text-gray-700 leading-relaxed">
            ۱. دکمه‌ی <strong>اشتراک‌گذاری (Share)</strong> را در نوار پایین مرورگر Safari بزنید.
            <br />
            ۲. گزینه‌ی <strong>Add to Home Screen</strong> را انتخاب کنید تا آیکون حضوربان روی
            صفحه‌ی اصلی گوشی قرار بگیرد.
          </p>
        </ModalDialog>
      </>
    );
  }

  return null;
};
