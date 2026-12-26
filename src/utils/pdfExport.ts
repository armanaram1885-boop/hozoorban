import html2canvas from 'html2canvas';
import { PDFDocument } from 'pdf-lib';
import type {
  FacultyArticle,
  FacultyPointEntry,
  FacultyPointsState,
  QuestionBankItem,
} from '../types';
import {
  classifyPromotionPeriod,
  FACULTY_ARTICLES,
  formatShortJalali,
  getArticleMeta,
  isCulturalInCurrentRank,
} from '../data/pointsStore';
import { formatFileSize, getAttachmentRecord } from './fileDb';
import { persianDate, toPersianDigits } from './persian';
import {
  buildExamPaperHtml,
  buildPromotionReportHtml,
  escapeHtml,
  type ExamPaperConfig,
  type PromotionReportConfig,
} from './printTemplates';

const A4_PORTRAIT_W = 595.28;
const A4_PORTRAIT_H = 841.89;
const A4_LANDSCAPE_W = 841.89;
const A4_LANDSCAPE_H = 595.28;

const ARTICLE_ORDER: FacultyArticle[] = ['cultural', 'educational', 'research', 'executive'];

function vazirmatnFontFaceCss(): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return `
    @font-face {
      font-family: "Vazirmatn";
      src: url("${origin}/fonts/Vazirmatn-Regular.woff2") format("woff2");
      font-weight: 400;
      font-style: normal;
    }
    @font-face {
      font-family: "Vazirmatn";
      src: url("${origin}/fonts/Vazirmatn-SemiBold.woff2") format("woff2");
      font-weight: 600;
      font-style: normal;
    }
    @font-face {
      font-family: "Vazirmatn";
      src: url("${origin}/fonts/Vazirmatn-Bold.woff2") format("woff2");
      font-weight: 700;
      font-style: normal;
    }
    @font-face {
      font-family: "Vazirmatn";
      src: url("${origin}/fonts/Vazirmatn-ExtraBold.woff2") format("woff2");
      font-weight: 800;
      font-style: normal;
    }
  `;
}

function downloadPdfBytes(bytes: Uint8Array, filename: string): void {
  const blob = new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], {
    type: 'application/pdf',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 8000);
}

async function waitForDocumentAssets(doc: Document): Promise<void> {
  try {
    if ('fonts' in doc && doc.fonts?.ready) {
      await Promise.race([
        doc.fonts.ready,
        new Promise((resolve) => window.setTimeout(resolve, 2500)),
      ]);
    }
  } catch {
    // Continue even if font API rejects
  }

  const imgs = Array.from(doc.images);
  if (imgs.length > 0) {
    await Promise.all(
      imgs.map((img) => {
        if (img.complete) return Promise.resolve();
        return new Promise<void>((resolve) => {
          const done = () => resolve();
          img.addEventListener('load', done, { once: true });
          img.addEventListener('error', done, { once: true });
          window.setTimeout(done, 2500);
        });
      }),
    );
  }
  await new Promise((resolve) => window.setTimeout(resolve, 80));
}

async function mountOffscreenIframe(
  html: string,
  widthPx: number,
  heightPx: number,
): Promise<{ doc: Document; cleanup: () => void }> {
  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.left = '-12000px';
  iframe.style.top = '0';
  iframe.style.width = `${widthPx}px`;
  iframe.style.height = `${heightPx}px`;
  iframe.style.border = '0';
  iframe.style.opacity = '0';
  iframe.style.pointerEvents = 'none';
  iframe.style.background = '#ffffff';
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument ?? iframe.contentWindow?.document;
  if (!doc) {
    document.body.removeChild(iframe);
    throw new Error('ایجاد بستر خروجی PDF ناموفق بود.');
  }

  doc.open();
  doc.write(html);
  doc.close();

  await waitForDocumentAssets(doc);

  return {
    doc,
    cleanup: () => {
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
    },
  };
}

async function canvasToPngBytes(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png', 1));
  if (blob) {
    return new Uint8Array(await blob.arrayBuffer());
  }
  const dataUrl = canvas.toDataURL('image/png');
  const base64 = dataUrl.split(',')[1] ?? '';
  const binary = atob(base64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

async function captureElementAsPng(
  el: HTMLElement,
  windowWidth: number,
  scale = 2,
): Promise<{ bytes: Uint8Array; width: number; height: number }> {
  const canvas = await html2canvas(el, {
    scale,
    backgroundColor: '#ffffff',
    useCORS: true,
    allowTaint: false,
    logging: false,
    windowWidth,
    imageTimeout: 4000,
  });
  return {
    bytes: await canvasToPngBytes(canvas),
    width: canvas.width,
    height: canvas.height,
  };
}

function fitRect(
  srcW: number,
  srcH: number,
  boxW: number,
  boxH: number,
): { w: number; h: number; offsetX: number; offsetY: number } {
  if (srcW <= 0 || srcH <= 0 || boxW <= 0 || boxH <= 0) {
    return { w: boxW, h: boxH, offsetX: 0, offsetY: 0 };
  }
  const ratio = Math.min(boxW / srcW, boxH / srcH);
  const w = srcW * ratio;
  const h = srcH * ratio;
  return {
    w,
    h,
    offsetX: (boxW - w) / 2,
    offsetY: (boxH - h) / 2,
  };
}

function swapRtlParensForHtml2Canvas(doc: Document): void {
  const win = doc.defaultView;
  if (!win || !doc.body) return;
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
  let node: Node | null = walker.nextNode();
  while (node) {
    const val = node.nodeValue;
    if (val && (val.includes('(') || val.includes(')'))) {
      const parent = node.parentElement;
      const dir = parent ? win.getComputedStyle(parent).direction : 'rtl';
      if (dir === 'rtl') {
        // html2canvas draws RTL text runs without Unicode mirroring for ASCII parentheses.
        node.nodeValue = val
          .replace(/\(/g, '\uE000')
          .replace(/\)/g, '(')
          .replace(/\uE000/g, ')');
      }
    }
    node = walker.nextNode();
  }
}

export async function exportPromotionFormPdf(
  config: PromotionReportConfig,
  state: FacultyPointsState,
  options?: { download?: boolean },
): Promise<{ filename: string; bytes: Uint8Array }> {
  const html = buildPromotionReportHtml(config, state);
  const renderWidth = 1100;
  const { doc, cleanup } = await mountOffscreenIframe(html, renderWidth, 760);

  try {
    // html2canvas draws Vazirmatn slightly below center because it uses Latin alphabetic baseline metrics.
    // Apply a capture-only vertical padding offset inside the offscreen iframe so every box is centered.
    const fixStyle = doc.createElement('style');
    fixStyle.textContent = `
      th, td {
        padding-top: 2px !important;
        padding-bottom: 11px !important;
      }
      th.v-head {
        padding: 0 !important;
      }
      .sig-row td, .sig-row-exec td {
        padding-top: 7px !important;
        padding-bottom: 10px !important;
      }
      .p5-summary td {
        padding-top: 1px !important;
        padding-bottom: 7px !important;
      }
      .sec-box {
        padding-top: 5px !important;
        padding-bottom: 12px !important;
      }
      .p1-title h1, .p1-title h2, .art-title, .art-note, .art-sub, .page-num {
        padding-bottom: 3px !important;
      }
    `;
    doc.head.appendChild(fixStyle);

    // Slight delay so layout settles after injecting capture compensation CSS
    await new Promise((resolve) => window.setTimeout(resolve, 60));
    swapRtlParensForHtml2Canvas(doc);

    const pages = Array.from(doc.querySelectorAll<HTMLElement>('.page'));
    if (pages.length === 0) {
      throw new Error('صفحات فرم ترفیع یافت نشد.');
    }

    const pdf = await PDFDocument.create();
    const margin = 16;
    const availW = A4_LANDSCAPE_W - margin * 2;
    const availH = A4_LANDSCAPE_H - margin * 2;

    for (const pageEl of pages) {
      pageEl.style.width = '1060px';
      pageEl.style.minHeight = '720px';
      pageEl.style.margin = '0 auto';
      pageEl.style.padding = '18px 20px 14px';
      pageEl.style.background = '#ffffff';
      pageEl.style.pageBreakBefore = 'auto';
      pageEl.style.breakBefore = 'auto';

      const captured = await captureElementAsPng(pageEl, renderWidth, 2);
      const img = await pdf.embedPng(captured.bytes);
      const fit = fitRect(img.width, img.height, availW, availH);

      const pdfPage = pdf.addPage([A4_LANDSCAPE_W, A4_LANDSCAPE_H]);
      pdfPage.drawImage(img, {
        x: margin + fit.offsetX,
        y: margin + fit.offsetY,
        width: fit.w,
        height: fit.h,
      });
    }

    const bytes = await pdf.save();
    const filename = `rotbeban-form-${persianDate(Date.now()).replace(/\//g, '-')}.pdf`;
    if (options?.download !== false) {
      downloadPdfBytes(bytes, filename);
    }
    return { filename, bytes };
  } finally {
    cleanup();
  }
}

function isPdfMimeOrName(mime?: string, name?: string): boolean {
  const m = (mime ?? '').toLowerCase();
  const n = (name ?? '').toLowerCase();
  return m === 'application/pdf' || n.endsWith('.pdf');
}

function isImageMimeOrName(mime?: string, name?: string): boolean {
  const m = (mime ?? '').toLowerCase();
  const n = (name ?? '').toLowerCase();
  return (
    m.startsWith('image/') ||
    /\.(png|jpe?g|webp|gif|bmp)$/i.test(n)
  );
}

async function normalizeImageToEmbeddable(
  data: ArrayBuffer,
  mimeType: string,
  name: string,
): Promise<{ format: 'png' | 'jpg'; bytes: Uint8Array }> {
  const lowerMime = mimeType.toLowerCase();
  const lowerName = name.toLowerCase();
  if (lowerMime === 'image/png' || lowerName.endsWith('.png')) {
    return { format: 'png', bytes: new Uint8Array(data) };
  }
  if (
    lowerMime === 'image/jpeg' ||
    lowerMime === 'image/jpg' ||
    lowerName.endsWith('.jpg') ||
    lowerName.endsWith('.jpeg')
  ) {
    return { format: 'jpg', bytes: new Uint8Array(data) };
  }

  // Convert webp/gif/bmp via browser canvas to PNG
  const blob = new Blob([data], { type: mimeType || 'image/png' });
  const objectUrl = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('خواندن تصویر ناموفق بود.'));
      el.src = objectUrl;
    });
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || img.width || 1;
    canvas.height = img.naturalHeight || img.height || 1;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('خطا در تبدیل تصویر');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0);
    return { format: 'png', bytes: await canvasToPngBytes(canvas) };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

async function renderSnippetToPng(
  innerHtml: string,
  widthPx: number,
  scale = 1.9,
): Promise<{ bytes: Uint8Array; width: number; height: number }> {
  const html = `<!doctype html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <style>
    ${vazirmatnFontFaceCss()}
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      color: #0f172a;
      direction: rtl;
      font-family: "Vazirmatn", "Tahoma", sans-serif;
    }
    #root {
      width: ${widthPx}px;
      background: #ffffff;
    }
  </style>
</head>
<body><div id="root">${innerHtml}</div></body>
</html>`;

  const { doc, cleanup } = await mountOffscreenIframe(html, widthPx, 1123);
  try {
    swapRtlParensForHtml2Canvas(doc);
    const root = doc.getElementById('root') ?? doc.body;
    return await captureElementAsPng(root, widthPx, scale);
  } finally {
    cleanup();
  }
}

function buildDossierCoverHtml(
  config: PromotionReportConfig,
  grouped: Array<{ article: FacultyArticle; entries: FacultyPointEntry[] }>,
  totalCount: number,
): string {
  const uniName = escapeHtml(config.universityName || 'دانشگاه حضرت معصومه (س)');
  const profName = escapeHtml(config.professorName || 'عضو محترم هیئت علمی');
  const rankLabel = config.academicRank ? escapeHtml(config.academicRank) : 'ثبت‌نشده';
  const deadline = config.promotionWindow
    ? formatShortJalali(config.promotionWindow.endDate)
    : 'تعیین‌نشده';

  const sectionsHtml = grouped
    .map(({ article, entries }) => {
      const meta = getArticleMeta(article);
      if (entries.length === 0) return '';
      const rows = entries
        .map((e, i) => {
          const attName = escapeHtml(e.attachment?.name || 'فایل پیوست');
          const dateTxt = formatShortJalali(persianDate(e.dateMillis));
          const rankNote =
            e.article === 'cultural' && (e.academicRank || config.academicRank)
              ? ` <span style="color:#475569;font-size:10px;">(${escapeHtml(e.academicRank || config.academicRank || '')})</span>`
              : '';
          return `
            <tr>
              <td style="text-align:center;width:38px;border:1px solid #cbd5e1;padding:6px 4px;">${toPersianDigits(i + 1)}</td>
              <td style="border:1px solid #cbd5e1;padding:6px 8px;font-weight:700;">${escapeHtml(e.title)}${rankNote}</td>
              <td style="text-align:center;width:88px;border:1px solid #cbd5e1;padding:6px 4px;">${dateTxt}</td>
              <td style="text-align:center;width:58px;border:1px solid #cbd5e1;padding:6px 4px;font-weight:700;">${toPersianDigits(e.score)}</td>
              <td style="border:1px solid #cbd5e1;padding:6px 8px;font-size:10.5px;color:#334155;word-break:break-all;"><span dir="ltr">${attName}</span></td>
            </tr>`;
        })
        .join('');

      return `
        <div style="margin-top:16px;">
          <div style="background:#f1f5f9;border-right:4px solid #0f766e;padding:7px 12px;font-size:13px;font-weight:800;color:#0f172a;margin-bottom:6px;">
            ${escapeHtml(meta.number)} — ${escapeHtml(meta.label)}
            <span style="font-weight:600;color:#475569;font-size:11.5px;margin-right:8px;">(${toPersianDigits(entries.length)} پیوست)</span>
          </div>
          <table style="width:100%;border-collapse:collapse;font-size:11.5px;">
            <thead>
              <tr style="background:#f8fafc;">
                <th style="border:1px solid #cbd5e1;padding:6px 4px;width:38px;">ردیف</th>
                <th style="border:1px solid #cbd5e1;padding:6px 8px;text-align:right;">عنوان فعالیت</th>
                <th style="border:1px solid #cbd5e1;padding:6px 4px;width:88px;">تاریخ</th>
                <th style="border:1px solid #cbd5e1;padding:6px 4px;width:58px;">امتیاز</th>
                <th style="border:1px solid #cbd5e1;padding:6px 8px;text-align:right;">نام فایل پیوست</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>`;
    })
    .join('');

  return `
    <div style="padding:36px 38px;min-height:1100px;display:flex;flex-direction:column;">
      <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:2px solid #0f766e;padding-bottom:14px;">
        <div>
          <div style="font-size:21px;font-weight:800;color:#0f172a;">پرونده مستندات و پیوست‌های ترفیع</div>
          <div style="font-size:13.5px;font-weight:600;color:#0f766e;margin-top:4px;">${uniName}</div>
        </div>
        <img src="${escapeHtml(config.universityLogoSrc || '/university-logo.png')}" alt="${uniName}" style="width:62px;height:62px;object-fit:contain;" />
      </div>

      <table style="width:100%;border-collapse:collapse;margin-top:16px;font-size:12px;">
        <tr>
          <td style="border:1px solid #cbd5e1;padding:8px 10px;background:#f8fafc;width:50%;">
            <strong style="color:#334155;">نام و نام خانوادگی:</strong> ${profName}
          </td>
          <td style="border:1px solid #cbd5e1;padding:8px 10px;background:#f8fafc;width:50%;">
            <strong style="color:#334155;">مرتبه علمی:</strong> ${rankLabel}
          </td>
        </tr>
        <tr>
          <td style="border:1px solid #cbd5e1;padding:8px 10px;">
            <strong style="color:#334155;">دانشکده / گروه:</strong> ${escapeHtml([config.faculty, config.department].filter(Boolean).join(' — ') || 'ثبت‌نشده')}
          </td>
          <td style="border:1px solid #cbd5e1;padding:8px 10px;">
            <strong style="color:#334155;">موعد ترفیع:</strong> ${deadline}
          </td>
        </tr>
        <tr>
          <td colspan="2" style="border:1px solid #cbd5e1;padding:8px 10px;background:#ecfdf5;color:#065f46;font-weight:700;">
            تعداد کل فایل‌های پیوست مرتب‌شده بر اساس مواد چهارگانه: ${toPersianDigits(totalCount)} مدرک
          </td>
        </tr>
      </table>

      <div style="margin-top:10px;font-size:11px;color:#64748b;line-height:1.7;">
        تمامی پیوست‌های زیر به‌ترتیب از <strong>ماده ۱ (فرهنگی)</strong> تا <strong>ماده ۴ (اجرایی)</strong> در صفحات بعدی (کاغذ A4) درج شده‌اند.
      </div>

      ${sectionsHtml}

      <div style="margin-top:auto;padding-top:18px;border-top:1px solid #e2e8f0;display:flex;justify-content:space-between;font-size:10.5px;color:#64748b;">
        <span>تهیه‌شده با استادیار (رتبه‌بان)</span>
        <span>تاریخ خروجی: ${formatShortJalali(persianDate(Date.now()))}</span>
      </div>
    </div>
  `;
}

function buildAttachmentCaptionHtml(
  entry: FacultyPointEntry,
  orderIndex: number,
  totalCount: number,
  pageNote?: string,
  rankFallback?: string,
): string {
  const meta = getArticleMeta(entry.article);
  const rankTag =
    entry.article === 'cultural' && (entry.academicRank || rankFallback)
      ? ` · مرتبه ${escapeHtml(entry.academicRank || rankFallback || '')}`
      : '';
  return `
    <div style="padding:12px 18px;background:#f8fafc;border-bottom:2px solid #0f766e;display:flex;align-items:center;justify-content:space-between;gap:12px;">
      <div style="min-width:0;flex:1;">
        <div style="font-size:11px;font-weight:800;color:#0f766e;">
          ${escapeHtml(meta.number)} (${escapeHtml(meta.shortLabel)})${rankTag}
          <span style="color:#64748b;font-weight:600;margin-right:8px;">· مدرک ${toPersianDigits(orderIndex)} از ${toPersianDigits(totalCount)}${pageNote ? ` — ${escapeHtml(pageNote)}` : ''}</span>
        </div>
        <div style="font-size:13.5px;font-weight:800;color:#0f172a;margin-top:2px;line-height:1.45;">
          ${escapeHtml(entry.title)}
        </div>
      </div>
      <div style="text-align:left;flex-shrink:0;font-size:11px;color:#334155;line-height:1.55;">
        <div><strong>امتیاز:</strong> ${toPersianDigits(entry.score)}</div>
        <div><strong>تاریخ:</strong> ${formatShortJalali(persianDate(entry.dateMillis))}</div>
      </div>
    </div>
  `;
}

function buildFallbackAttachmentPageHtml(
  entry: FacultyPointEntry,
  fileName: string,
  fileSizeText: string,
  reason: string,
): string {
  const meta = getArticleMeta(entry.article);
  return `
    <div style="padding:36px 38px;min-height:920px;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;">
      <div style="width:100%;max-width:560px;border:2px dashed #cbd5e1;border-radius:16px;padding:34px 28px;background:#f8fafc;">
        <div style="font-size:13px;font-weight:800;color:#0f766e;">${escapeHtml(meta.number)} — ${escapeHtml(meta.label)}</div>
        <div style="font-size:18px;font-weight:800;color:#0f172a;margin-top:10px;">${escapeHtml(entry.title)}</div>
        <div style="font-size:12.5px;color:#334155;margin-top:14px;line-height:1.9;">
          <div><strong>نام فایل:</strong> ${escapeHtml(fileName)}</div>
          <div><strong>حجم فایل:</strong> ${escapeHtml(fileSizeText)}</div>
          <div><strong>تاریخ فعالیت:</strong> ${formatShortJalali(persianDate(entry.dateMillis))}</div>
          <div><strong>امتیاز:</strong> ${toPersianDigits(entry.score)}</div>
        </div>
        <div style="margin-top:18px;padding:10px 14px;border-radius:10px;background:#fef3c7;color:#92400e;font-size:12px;font-weight:700;line-height:1.7;">
          ${escapeHtml(reason)}
        </div>
      </div>
    </div>
  `;
}

export async function exportAttachmentsDossierPdf(
  config: PromotionReportConfig,
  state: FacultyPointsState,
  options?: { download?: boolean },
): Promise<{ filename: string; bytes: Uint8Array | null; attachmentCount: number; skippedCount: number }> {
  const relevantEntries = state.entries.filter((entry) => {
    if (!entry.attachment) return false;
    if (entry.article === 'cultural') {
      if (config.period === 'all') return true;
      return isCulturalInCurrentRank(entry, config.academicRank);
    }
    if (config.period === 'all' || !config.promotionWindow) return true;
    return classifyPromotionPeriod(entry.dateMillis, config.promotionWindow) === config.period;
  });

  if (relevantEntries.length === 0) {
    return { filename: '', bytes: null, attachmentCount: 0, skippedCount: 0 };
  }

  const grouped = ARTICLE_ORDER.map((article) => ({
    article,
    entries: relevantEntries
      .filter((e) => e.article === article)
      .sort((a, b) => a.dateMillis - b.dateMillis),
  }));

  const orderedEntries = grouped.flatMap((g) => g.entries);
  const totalCount = orderedEntries.length;

  const outPdf = await PDFDocument.create();
  const marginX = 24;
  const marginTop = 20;
  const marginBottom = 22;

  // 1. Cover & Table of Contents page
  const coverSnippet = await renderSnippetToPng(
    buildDossierCoverHtml(config, grouped, totalCount),
    794,
    1.75,
  );
  const coverImg = await outPdf.embedPng(coverSnippet.bytes);
  const coverFit = fitRect(coverImg.width, coverImg.height, A4_PORTRAIT_W, A4_PORTRAIT_H);
  const coverPage = outPdf.addPage([A4_PORTRAIT_W, A4_PORTRAIT_H]);
  coverPage.drawImage(coverImg, {
    x: coverFit.offsetX,
    y: A4_PORTRAIT_H - coverFit.h,
    width: coverFit.w,
    height: coverFit.h,
  });

  let skippedCount = 0;

  // 2. Append each attachment organized by Articles 1–4
  for (let i = 0; i < orderedEntries.length; i++) {
    const entry = orderedEntries[i];
    const meta = entry.attachment!;
    const record = await getAttachmentRecord(meta.id);
    const captionWidthPx = 794;

    if (!record || !record.data || record.data.byteLength === 0) {
      skippedCount += 1;
      const cap = await renderSnippetToPng(
        buildAttachmentCaptionHtml(entry, i + 1, totalCount, 'فایل یافت نشد', config.academicRank),
        captionWidthPx,
        1.7,
      );
      const body = await renderSnippetToPng(
        buildFallbackAttachmentPageHtml(
          entry,
          meta.name,
          formatFileSize(meta.size),
          'محتوای این فایل در حافظه دستگاه یافت نشد.',
        ),
        captionWidthPx,
        1.5,
      );
      const capImg = await outPdf.embedPng(cap.bytes);
      const bodyImg = await outPdf.embedPng(body.bytes);
      const p = outPdf.addPage([A4_PORTRAIT_W, A4_PORTRAIT_H]);
      const capH = (capImg.height / capImg.width) * A4_PORTRAIT_W;
      p.drawImage(capImg, { x: 0, y: A4_PORTRAIT_H - capH, width: A4_PORTRAIT_W, height: capH });
      const fit = fitRect(bodyImg.width, bodyImg.height, A4_PORTRAIT_W - marginX * 2, A4_PORTRAIT_H - capH - marginBottom);
      p.drawImage(bodyImg, {
        x: marginX + fit.offsetX,
        y: marginBottom + fit.offsetY,
        width: fit.w,
        height: fit.h,
      });
      continue;
    }

    const effectiveMime = record.mimeType || meta.mimeType || '';
    const effectiveName = record.name || meta.name || 'attachment';

    if (isPdfMimeOrName(effectiveMime, effectiveName)) {
      try {
        const srcPdf = await PDFDocument.load(record.data, { ignoreEncryption: true });
        const srcPages = srcPdf.getPages();
        const embeddedPages = await outPdf.embedPages(srcPages);

        for (let pi = 0; pi < embeddedPages.length; pi++) {
          const ep = embeddedPages[pi];
          const pageNote =
            embeddedPages.length > 1
              ? `صفحه ${toPersianDigits(pi + 1)} از ${toPersianDigits(embeddedPages.length)}`
              : undefined;
          const cap = await renderSnippetToPng(
            buildAttachmentCaptionHtml(entry, i + 1, totalCount, pageNote, config.academicRank),
            captionWidthPx,
            1.7,
          );
          const capImg = await outPdf.embedPng(cap.bytes);
          const capH = Math.min(72, (capImg.height / capImg.width) * A4_PORTRAIT_W);

          const pdfPage = outPdf.addPage([A4_PORTRAIT_W, A4_PORTRAIT_H]);
          pdfPage.drawImage(capImg, {
            x: 0,
            y: A4_PORTRAIT_H - capH,
            width: A4_PORTRAIT_W,
            height: capH,
          });

          const availW = A4_PORTRAIT_W - marginX * 2;
          const availH = A4_PORTRAIT_H - capH - marginTop * 0.6 - marginBottom;
          const fit = fitRect(ep.width, ep.height, availW, availH);
          pdfPage.drawPage(ep, {
            x: marginX + fit.offsetX,
            y: marginBottom + fit.offsetY,
            width: fit.w,
            height: fit.h,
          });
        }
      } catch {
        skippedCount += 1;
        const cap = await renderSnippetToPng(
          buildAttachmentCaptionHtml(entry, i + 1, totalCount, 'خطا در خواندن PDF', config.academicRank),
          captionWidthPx,
          1.7,
        );
        const body = await renderSnippetToPng(
          buildFallbackAttachmentPageHtml(
            entry,
            effectiveName,
            formatFileSize(record.size || meta.size),
            'این فایل PDF رمزگذاری‌شده یا آسیب‌دیده است و امکان ادغام مستقیم آن وجود ندارد.',
          ),
          captionWidthPx,
          1.5,
        );
        const capImg = await outPdf.embedPng(cap.bytes);
        const bodyImg = await outPdf.embedPng(body.bytes);
        const p = outPdf.addPage([A4_PORTRAIT_W, A4_PORTRAIT_H]);
        const capH = (capImg.height / capImg.width) * A4_PORTRAIT_W;
        p.drawImage(capImg, { x: 0, y: A4_PORTRAIT_H - capH, width: A4_PORTRAIT_W, height: capH });
        const fit = fitRect(bodyImg.width, bodyImg.height, A4_PORTRAIT_W - marginX * 2, A4_PORTRAIT_H - capH - marginBottom);
        p.drawImage(bodyImg, {
          x: marginX + fit.offsetX,
          y: marginBottom + fit.offsetY,
          width: fit.w,
          height: fit.h,
        });
      }
      continue;
    }

    if (isImageMimeOrName(effectiveMime, effectiveName)) {
      try {
        const normalized = await normalizeImageToEmbeddable(record.data, effectiveMime, effectiveName);
        const img =
          normalized.format === 'jpg'
            ? await outPdf.embedJpg(normalized.bytes)
            : await outPdf.embedPng(normalized.bytes);
        const cap = await renderSnippetToPng(
          buildAttachmentCaptionHtml(entry, i + 1, totalCount, undefined, config.academicRank),
          captionWidthPx,
          1.7,
        );
        const capImg = await outPdf.embedPng(cap.bytes);
        const capH = Math.min(72, (capImg.height / capImg.width) * A4_PORTRAIT_W);

        const pdfPage = outPdf.addPage([A4_PORTRAIT_W, A4_PORTRAIT_H]);
        pdfPage.drawImage(capImg, {
          x: 0,
          y: A4_PORTRAIT_H - capH,
          width: A4_PORTRAIT_W,
          height: capH,
        });

        const availW = A4_PORTRAIT_W - marginX * 2;
        const availH = A4_PORTRAIT_H - capH - marginTop * 0.7 - marginBottom;
        const fit = fitRect(img.width, img.height, availW, availH);
        pdfPage.drawImage(img, {
          x: marginX + fit.offsetX,
          y: marginBottom + fit.offsetY,
          width: fit.w,
          height: fit.h,
        });
      } catch {
        skippedCount += 1;
        const cap = await renderSnippetToPng(
          buildAttachmentCaptionHtml(entry, i + 1, totalCount, 'خطا در تصویر', config.academicRank),
          captionWidthPx,
          1.7,
        );
        const body = await renderSnippetToPng(
          buildFallbackAttachmentPageHtml(
            entry,
            effectiveName,
            formatFileSize(record.size || meta.size),
            'قالب این تصویر قابل درج مستقیم در PDF نبود.',
          ),
          captionWidthPx,
          1.5,
        );
        const capImg = await outPdf.embedPng(cap.bytes);
        const bodyImg = await outPdf.embedPng(body.bytes);
        const p = outPdf.addPage([A4_PORTRAIT_W, A4_PORTRAIT_H]);
        const capH = (capImg.height / capImg.width) * A4_PORTRAIT_W;
        p.drawImage(capImg, { x: 0, y: A4_PORTRAIT_H - capH, width: A4_PORTRAIT_W, height: capH });
        const fit = fitRect(bodyImg.width, bodyImg.height, A4_PORTRAIT_W - marginX * 2, A4_PORTRAIT_H - capH - marginBottom);
        p.drawImage(bodyImg, {
          x: marginX + fit.offsetX,
          y: marginBottom + fit.offsetY,
          width: fit.w,
          height: fit.h,
        });
      }
      continue;
    }

    // Non-PDF, non-image attachment (e.g., Word doc/docx)
    skippedCount += 1;
    const cap = await renderSnippetToPng(
      buildAttachmentCaptionHtml(entry, i + 1, totalCount, 'فایل غیرتصویری', config.academicRank),
      captionWidthPx,
      1.7,
    );
    const body = await renderSnippetToPng(
      buildFallbackAttachmentPageHtml(
        entry,
        effectiveName,
        formatFileSize(record.size || meta.size),
        'این فایل قالب غیرتصویری/غیر-PDF دارد؛ برای چاپ تصویری مستقیم آن را به PDF یا تصویر تبدیل کنید.',
      ),
      captionWidthPx,
      1.5,
    );
    const capImg = await outPdf.embedPng(cap.bytes);
    const bodyImg = await outPdf.embedPng(body.bytes);
    const p = outPdf.addPage([A4_PORTRAIT_W, A4_PORTRAIT_H]);
    const capH = (capImg.height / capImg.width) * A4_PORTRAIT_W;
    p.drawImage(capImg, { x: 0, y: A4_PORTRAIT_H - capH, width: A4_PORTRAIT_W, height: capH });
    const fit = fitRect(bodyImg.width, bodyImg.height, A4_PORTRAIT_W - marginX * 2, A4_PORTRAIT_H - capH - marginBottom);
    p.drawImage(bodyImg, {
      x: marginX + fit.offsetX,
      y: marginBottom + fit.offsetY,
      width: fit.w,
      height: fit.h,
    });
  }

  const outBytes = await outPdf.save();
  const filename = `rotbeban-attachments-${persianDate(Date.now()).replace(/\//g, '-')}.pdf`;
  if (options?.download !== false) {
    downloadPdfBytes(outBytes, filename);
  }

  return {
    filename,
    bytes: outBytes,
    attachmentCount: totalCount,
    skippedCount,
  };
}

export async function exportExamPaperPdf(
  config: ExamPaperConfig,
  questions: QuestionBankItem[],
): Promise<{ filename: string; bytes: Uint8Array }> {
  const html = buildExamPaperHtml(config, questions);
  const renderWidth = 794; // A4 portrait at ~96 DPI
  const { doc, cleanup } = await mountOffscreenIframe(html, renderWidth, 1123);

  try {
    const fontStyle = doc.createElement('style');
    fontStyle.textContent = `
      ${vazirmatnFontFaceCss()}
      body { padding: 0 !important; background: #ffffff !important; }
      .sheet { min-height: 1086px !important; }
    `;
    doc.head.appendChild(fontStyle);

    await waitForDocumentAssets(doc);
    swapRtlParensForHtml2Canvas(doc);

    const sheetEl = doc.querySelector<HTMLElement>('.sheet');
    if (!sheetEl) {
      throw new Error('محتوای برگه امتحان یافت نشد.');
    }

    const pdf = await PDFDocument.create();
    const margin = 18;
    const availW = A4_PORTRAIT_W - margin * 2;
    const availH = A4_PORTRAIT_H - margin * 2;

    sheetEl.style.width = `${renderWidth - 6}px`;
    sheetEl.style.margin = '0 auto';
    sheetEl.style.background = '#ffffff';
    const captured = await captureElementAsPng(sheetEl, renderWidth, 2);
    const img = await pdf.embedPng(captured.bytes);

    // Always fit the entire exam sheet cleanly onto ONE single A4 portrait page
    const fit = fitRect(img.width, img.height, availW, availH);
    const pdfPage = pdf.addPage([A4_PORTRAIT_W, A4_PORTRAIT_H]);
    pdfPage.drawImage(img, {
      x: margin + fit.offsetX,
      y: A4_PORTRAIT_H - margin - fit.h - fit.offsetY,
      width: fit.w,
      height: fit.h,
    });

    const bytes = await pdf.save();
    const cleanCourse = (config.courseName || 'exam').trim().replace(/[:\\/*?"<>|\s]+/g, '-');
    const filename = `exam-${cleanCourse}-${persianDate(Date.now()).replace(/\//g, '-')}.pdf`;
    return { filename, bytes };
  } finally {
    cleanup();
  }
}

export { FACULTY_ARTICLES };
