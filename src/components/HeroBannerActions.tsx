import React, { useState } from 'react';
import { ArrowLeft, Info, MoreVertical, Settings } from 'lucide-react';

interface HeroBannerActionsProps {
  onBack?: () => void;
  onOpenSettings?: () => void;
  onOpenAbout?: () => void;
}

export const HeroBannerActions: React.FC<HeroBannerActionsProps> = ({
  onBack,
  onOpenSettings,
  onOpenAbout,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);

  if (!onBack && !onOpenSettings && !onOpenAbout) return null;

  return (
    <div className="absolute left-3 top-3 z-30 flex items-center gap-1.5">
      {(onOpenSettings || onOpenAbout) && (
        <div className="relative">
          <button
            type="button"
            aria-label="گزینه‌ها"
            onClick={() => setMenuOpen((prev) => !prev)}
            className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 active:scale-95 border border-white/20 backdrop-blur-sm text-white flex items-center justify-center cursor-pointer transition focus-visible:outline-2 focus-visible:outline-white"
          >
            <MoreVertical className="w-[18px] h-[18px]" strokeWidth={2.2} />
          </button>

          {menuOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(false)} />
              <div className="absolute left-0 top-11 w-52 rounded-2xl bg-white dark:bg-slate-900 text-[#0F172A] dark:text-slate-100 shadow-xl py-1.5 z-50 border border-slate-100 dark:border-slate-700 overflow-hidden">
                {onOpenSettings && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenSettings();
                    }}
                    className="w-full text-right px-4 py-3 text-[14px] text-[#0F172A] dark:text-slate-100 font-semibold hover:bg-[#F8FAFC] dark:hover:bg-slate-800 cursor-pointer flex items-center gap-2.5 transition"
                  >
                    <Settings className="w-4.5 h-4.5 text-[var(--hb-primary)] shrink-0" />
                    <span>تنظیمات</span>
                  </button>
                )}
                {onOpenSettings && onOpenAbout && (
                  <div className="mx-3 border-t border-slate-100 dark:border-slate-800" />
                )}
                {onOpenAbout && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenAbout();
                    }}
                    className="w-full text-right px-4 py-3 text-[14px] text-[#0F172A] dark:text-slate-100 font-semibold hover:bg-[#F8FAFC] dark:hover:bg-slate-800 cursor-pointer flex items-center gap-2.5 transition"
                  >
                    <Info className="w-4.5 h-4.5 text-[var(--hb-primary)] shrink-0" />
                    <span>درباره سازنده</span>
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {onBack && (
        <button
          type="button"
          aria-label="بازگشت به استادیار"
          onClick={onBack}
          className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 active:scale-95 border border-white/20 backdrop-blur-sm text-white flex items-center justify-center cursor-pointer transition focus-visible:outline-2 focus-visible:outline-white"
        >
          <ArrowLeft className="w-[18px] h-[18px]" strokeWidth={2.2} />
        </button>
      )}
    </div>
  );
};
