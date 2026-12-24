import React from 'react';
import { GraduationCap } from 'lucide-react';
import { toPersianDigits } from '../utils/persian';

interface StatCardProps {
  label: string;
  value: string;
  color: string;
  bgColor: string;
}

export const StatCard: React.FC<StatCardProps> = ({ label, value, color, bgColor }) => (
  <div
    className="flex-1 rounded-[14px] p-3 flex flex-col items-center justify-center"
    style={{ backgroundColor: bgColor }}
  >
    <span className="text-[23px] font-bold leading-tight" style={{ color }}>
      {value}
    </span>
    <span className="text-[12px] mt-0.5" style={{ color }}>
      {label}
    </span>
  </div>
);

interface EmptyStateProps {
  title: string;
  subtitle: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({ title, subtitle }) => (
  <div className="w-full py-10 px-6 flex flex-col items-center text-center">
    <GraduationCap className="w-13 h-13 text-[#0F766E] mb-2" strokeWidth={1.8} />
    <p className="font-bold text-[15px] text-[#0F172A]">{title}</p>
    <p className="text-[13px] text-slate-500 mt-1">{subtitle}</p>
  </div>
);

interface CircularProgressProps {
  percent: number;
  size?: number;
  strokeWidth?: number;
  color: string;
  trackColor?: string;
  labelSizeClass?: string;
  labelColor?: string;
  hideLabel?: boolean;
}

export const CircularProgress: React.FC<CircularProgressProps> = ({
  percent,
  size = 82,
  strokeWidth = 9,
  color,
  trackColor = '#E2E8F0',
  labelSizeClass = 'text-[17px]',
  labelColor,
  hideLabel = false,
}) => {
  const clamped = Math.max(0, Math.min(100, percent));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div
      className="relative flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={trackColor}
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="transition-all duration-300"
        />
      </svg>
      {!hideLabel && (
        <span
          className={`absolute font-bold tabular-nums ${labelSizeClass}`}
          style={{ color: labelColor ?? color }}
        >
          {toPersianDigits(clamped)}٪
        </span>
      )}
    </div>
  );
};

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  actions?: React.ReactNode;
  containerColor?: string;
  roundedClass?: string;
}

export const ModalDialog: React.FC<ModalProps> = ({
  open,
  onClose,
  title,
  children,
  actions,
  containerColor = '#FFFFFF',
  roundedClass = 'rounded-[24px]',
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-3.5"
      onClick={onClose}
    >
      <div
        className={`w-full max-w-[390px] max-h-[90dvh] flex flex-col ${roundedClass} p-5 shadow-xl`}
        style={{ backgroundColor: containerColor }}
        onClick={(e) => e.stopPropagation()}
      >
        {title && (
          <h2 className="text-[18.5px] font-extrabold text-[#20252B] mb-3 shrink-0 leading-snug">
            {title}
          </h2>
        )}
        <div className="text-[14px] text-[#20252B] overflow-y-auto no-scrollbar flex-1 min-h-0">
          {children}
        </div>
        {actions && (
          <div className="mt-4 pt-2 border-t border-slate-100 flex items-center justify-end gap-2 shrink-0">
            {actions}
          </div>
        )}
      </div>
    </div>
  );
};
