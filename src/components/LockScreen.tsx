import React, { useCallback, useEffect, useState } from 'react';
import { Delete, Fingerprint, Lock } from 'lucide-react';
import { toPersianDigits } from '../utils/persian';
import { verifyBiometricCredential, verifyPin } from '../utils/security';

interface LockScreenProps {
  pinHash?: string;
  pinSalt?: string;
  biometricEnabled?: boolean;
  biometricCredentialId?: string;
  onUnlock: () => void;
}

const PIN_LENGTH = 4;

export const LockScreen: React.FC<LockScreenProps> = ({
  pinHash,
  pinSalt,
  biometricEnabled,
  biometricCredentialId,
  onUnlock,
}) => {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);

  const tryBiometric = useCallback(async () => {
    if (!biometricEnabled || !biometricCredentialId) return;
    setError('');
    const ok = await verifyBiometricCredential(biometricCredentialId);
    if (ok) {
      onUnlock();
    }
  }, [biometricEnabled, biometricCredentialId, onUnlock]);

  useEffect(() => {
    if (biometricEnabled && biometricCredentialId) {
      void tryBiometric();
    }
  }, [biometricEnabled, biometricCredentialId, tryBiometric]);

  const submitPin = useCallback(
    async (value: string) => {
      setChecking(true);
      try {
        const ok = await verifyPin(value, pinSalt, pinHash);
        if (ok) {
          setPin('');
          setError('');
          onUnlock();
        } else {
          setError('رمز عبور نادرست است');
          setPin('');
          try {
            navigator.vibrate?.([40, 40, 40]);
          } catch {
            // ignore
          }
        }
      } finally {
        setChecking(false);
      }
    },
    [pinSalt, pinHash, onUnlock],
  );

  const pushDigit = (digit: string) => {
    if (checking || pin.length >= PIN_LENGTH) return;
    setError('');
    const next = `${pin}${digit}`;
    setPin(next);
    if (next.length === PIN_LENGTH) {
      void submitPin(next);
    }
  };

  const popDigit = () => {
    if (checking || pin.length === 0) return;
    setError('');
    setPin((prev) => prev.slice(0, -1));
  };

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

  return (
    <div
      dir="rtl"
      style={{
        background:
          'linear-gradient(to bottom, var(--hb-lock-from), var(--hb-lock-via), var(--hb-lock-to))',
      }}
      className="fixed inset-0 z-[100] text-white flex flex-col items-center justify-between px-6 py-12 select-none"
    >
      {/* Top logo & prompt */}
      <div className="flex flex-col items-center gap-3 mt-4">
        <div className="w-20 h-20 rounded-[24px] bg-white/12 border border-white/25 backdrop-blur-md flex items-center justify-center shadow-[0_12px_32px_rgba(0,0,0,0.2)]">
          <img
            src="/hozorban-logo.png"
            alt="حضوربان"
            className="w-12 h-12 object-contain brightness-0 invert"
          />
        </div>
        <h1 className="text-[24px] font-extrabold tracking-tight">حضوربان</h1>
        <p className="text-[13.5px] text-emerald-100/90 flex items-center gap-1.5">
          <Lock className="w-3.5 h-3.5" />
          <span>برای ورود، رمز ۴ رقمی را وارد کنید</span>
        </p>

        {/* PIN dots */}
        <div className="flex items-center gap-4 mt-5" dir="ltr">
          {Array.from({ length: PIN_LENGTH }).map((_, idx) => {
            const filled = idx < pin.length;
            return (
              <span
                key={idx}
                className={`w-4 h-4 rounded-full border-2 transition-all duration-150 ${
                  filled
                    ? 'bg-white border-white scale-110 shadow-[0_0_12px_rgba(255,255,255,0.65)]'
                    : 'bg-transparent border-white/45'
                }`}
              />
            );
          })}
        </div>

        <p className="h-5 mt-1 text-[13px] font-semibold text-rose-200">{error}</p>
      </div>

      {/* Numeric keypad */}
      <div dir="ltr" className="w-full max-w-[290px] grid grid-cols-3 gap-3.5 mb-4">
        {keys.map((d) => (
          <button
            key={d}
            type="button"
            disabled={checking}
            onClick={() => pushDigit(d)}
            className="h-[64px] rounded-full bg-white/12 hover:bg-white/20 active:bg-white/30 active:scale-95 border border-white/15 text-[24px] font-bold transition flex items-center justify-center cursor-pointer tabular-nums"
          >
            {toPersianDigits(d)}
          </button>
        ))}

        {biometricEnabled && biometricCredentialId ? (
          <button
            type="button"
            disabled={checking}
            onClick={() => void tryBiometric()}
            aria-label="باز کردن با اثر انگشت"
            className="h-[64px] rounded-full bg-emerald-400/20 hover:bg-emerald-400/30 active:scale-95 border border-emerald-200/35 text-emerald-100 transition flex items-center justify-center cursor-pointer"
          >
            <Fingerprint className="w-7 h-7" strokeWidth={1.9} />
          </button>
        ) : (
          <div />
        )}

        <button
          type="button"
          disabled={checking}
          onClick={() => pushDigit('0')}
          className="h-[64px] rounded-full bg-white/12 hover:bg-white/20 active:bg-white/30 active:scale-95 border border-white/15 text-[24px] font-bold transition flex items-center justify-center cursor-pointer tabular-nums"
        >
          {toPersianDigits('0')}
        </button>

        <button
          type="button"
          disabled={checking || pin.length === 0}
          onClick={popDigit}
          aria-label="پاک کردن"
          className="h-[64px] rounded-full bg-transparent hover:bg-white/12 active:scale-95 text-white/90 disabled:opacity-35 transition flex items-center justify-center cursor-pointer"
        >
          <Delete className="w-6 h-6" />
        </button>
      </div>
    </div>
  );
};
