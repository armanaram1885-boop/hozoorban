import { AppThemeId } from '../types';

export interface ThemeMeta {
  id: AppThemeId;
  name: string;
  subtitle: string;
  primary: string;
  soft: string;
  surface: string;
  metaColor: string;
  heroFilter: string;
  isDark?: boolean;
}

export const APP_THEMES: ThemeMeta[] = [
  {
    id: 'emerald',
    name: 'زمردی',
    subtitle: 'پیش‌فرض',
    primary: '#0F766E',
    soft: '#DCF5EC',
    surface: '#F4F9F7',
    metaColor: '#0F766E',
    heroFilter: 'none',
  },
  {
    id: 'blue',
    name: 'آبی',
    subtitle: 'روشن و شاداب',
    primary: '#2563EB',
    soft: '#DBEAFE',
    surface: '#F0F7FF',
    metaColor: '#2563EB',
    heroFilter: 'grayscale(1) contrast(1.06) brightness(1.04)',
  },
  {
    id: 'pink',
    name: 'صورتی',
    subtitle: 'رز و ملایم',
    primary: '#DB2777',
    soft: '#FCE7F3',
    surface: '#FDF2F8',
    metaColor: '#DB2777',
    heroFilter: 'grayscale(1) contrast(1.05) brightness(1.06)',
  },
  {
    id: 'navy',
    name: 'کاراملی',
    subtitle: 'گرم و دلنشین',
    primary: '#D99058',
    soft: '#F6E5D5',
    surface: '#FBF6F1',
    metaColor: '#D99058',
    heroFilter: 'grayscale(1) contrast(1.04) brightness(1.0)',
  },
  {
    id: 'indigo',
    name: 'سرمه‌ای',
    subtitle: 'همرنگ آیکون برنامه',
    primary: '#163A6B',
    soft: '#E5EDF8',
    surface: '#F2F5FA',
    metaColor: '#0E284D',
    heroFilter: 'grayscale(1) contrast(1.08) brightness(0.92)',
  },
  {
    id: 'plum',
    name: 'ارغوانی',
    subtitle: 'ملایم',
    primary: '#7E22CE',
    soft: '#F3E8FF',
    surface: '#F8F4FC',
    metaColor: '#7E22CE',
    heroFilter: 'grayscale(1) contrast(1.05) brightness(0.98)',
  },
  {
    id: 'amber',
    name: 'کهربایی',
    subtitle: 'گرم',
    primary: '#B45309',
    soft: '#FEF3C7',
    surface: '#FBF7F0',
    metaColor: '#B45309',
    heroFilter: 'grayscale(1) contrast(1.05) brightness(0.96)',
  },
  {
    id: 'gray',
    name: 'ساده',
    subtitle: 'طوسی ملایم',
    primary: '#475569',
    soft: '#E2E8F0',
    surface: '#F3F4F6',
    metaColor: '#475569',
    heroFilter: 'grayscale(1) contrast(0.95) brightness(1.04)',
  },
  {
    id: 'dark',
    name: 'شبانه',
    subtitle: 'حالت تاریک',
    primary: '#14B8A6',
    soft: '#1E293B',
    surface: '#0F172A',
    metaColor: '#0F172A',
    heroFilter: 'brightness(0.76) saturate(0.88)',
    isDark: true,
  },
];

const VALID_THEME_IDS = new Set<string>(APP_THEMES.map((t) => t.id));

export function isValidThemeId(value: unknown): value is AppThemeId {
  return typeof value === 'string' && VALID_THEME_IDS.has(value);
}

export function getThemeMeta(themeId: AppThemeId | undefined): ThemeMeta {
  return APP_THEMES.find((t) => t.id === themeId) ?? APP_THEMES[0];
}

export function applyTheme(themeId: AppThemeId | undefined): void {
  if (typeof document === 'undefined') return;
  const meta = getThemeMeta(themeId);
  document.documentElement.dataset.theme = meta.id;
  document.documentElement.style.colorScheme = meta.isDark ? 'dark' : 'light';
  const themeColorMeta = document.querySelector('meta[name="theme-color"]');
  if (themeColorMeta) {
    themeColorMeta.setAttribute('content', meta.metaColor);
  }
}
