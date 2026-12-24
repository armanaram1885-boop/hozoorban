import type {
  FacultyPointsState,
  QuestionBankItem,
} from '../types';
import {
  FACULTY_ARTICLES,
  type PromotionWindow,
  computePointsSummary,
  classifyPromotionPeriod,
} from '../data/pointsStore';
import { persianDate, toPersianDigits } from './persian';

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function triggerHtmlPrint(html: string): boolean {
  try {
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.setAttribute('aria-hidden', 'true');
    document.body.appendChild(iframe);
    const doc = iframe.contentDocument ?? iframe.contentWindow?.document;
    if (!doc) {
      document.body.removeChild(iframe);
      return false;
    }
    doc.open();
    doc.write(html);
    doc.close();
    const doPrint = () => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch {
        // Ignore blocked print
      } finally {
        window.setTimeout(() => {
          if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
        }, 3000);
      }
    };
    window.setTimeout(doPrint, 350);
    return true;
  } catch {
    return false;
  }
}

export function downloadHtmlDocument(html: string, filename: string): void {
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export interface ExamPaperConfig {
  examTitle: string;
  universityName: string;
  universityLogoSrc: string;
  courseName: string;
  major: string;
  professorName: string;
  examDate: string;
  duration: string;
  allowedItems: string;
  includeAnswerKey: boolean;
  showAnswerLines: boolean;
  showPoints: boolean;
}

const OPTION_LABELS = ['الف', 'ب', 'ج', 'د'];

export function buildExamPaperHtml(
  config: ExamPaperConfig,
  questions: QuestionBankItem[],
): string {
  const totalPoints = questions.reduce(
    (sum, q) => sum + (typeof q.points === 'number' && Number.isFinite(q.points) ? q.points : 0),
    0,
  );
  const logoUrl = escapeHtml(config.universityLogoSrc || '/university-logo.png');
  const titleText = escapeHtml(config.examTitle || 'امتحان پایان نیمسال');
  const uniName = escapeHtml(config.universityName || 'دانشگاه حضرت معصومه (س)');

  const questionRows = questions
    .map((q, idx) => {
      const qNum = toPersianDigits(idx + 1);
      const pts =
        config.showPoints && typeof q.points === 'number' && Number.isFinite(q.points)
          ? `<span class="q-points">(${toPersianDigits(q.points)} نمره)</span>`
          : '';
      const optionsHtml =
        q.kind === 'mcq' && q.options && q.options.some((o) => o.trim())
          ? `<div class="options-grid">
              ${q.options
                .map((opt, oi) =>
                  opt.trim()
                    ? `<div class="opt-item"><strong>${OPTION_LABELS[oi] ?? toPersianDigits(oi + 1)})</strong> ${escapeHtml(opt.trim())}</div>`
                    : '',
                )
                .join('')}
            </div>`
          : '';
      const linesHtml =
        config.showAnswerLines && (q.kind === 'descriptive' || q.kind === 'short')
          ? `<div class="answer-lines">${
              q.kind === 'descriptive'
                ? '<div></div><div></div><div></div>'
                : '<div></div>'
            }</div>`
          : '';
      const tfHint =
        q.kind === 'truefalse'
          ? `<div class="tf-row"><span>☐ صحیح</span><span>☐ غلط</span></div>`
          : '';

      return `
        <div class="q-block">
          <div class="q-head">
            <div class="q-prompt"><strong>${qNum}.</strong> ${escapeHtml(q.prompt).replace(/\n/g, '<br/>')}</div>
            ${pts}
          </div>
          ${optionsHtml}
          ${tfHint}
          ${linesHtml}
        </div>
      `;
    })
    .join('');

  const answerKeyRows = config.includeAnswerKey
    ? `
      <div class="page-break"></div>
      <div class="sheet">
        <div class="header-band">
          <img src="${logoUrl}" alt="${uniName}" class="uni-logo" />
          <div class="header-center">
            <div class="exam-title">کلید پاسخنامه — ${titleText}</div>
            <div class="exam-sub">${escapeHtml(config.courseName || '—')}${config.professorName ? ` · استاد: ${escapeHtml(config.professorName)}` : ''}</div>
          </div>
          <img src="${logoUrl}" alt="${uniName}" class="uni-logo" />
        </div>
        <div class="questions-area">
          ${questions
            .map((q, idx) => {
              const ans = q.answer?.trim() || 'پاسخ ثبت نشده است.';
              return `
                <div class="key-row">
                  <strong>سوال ${toPersianDigits(idx + 1)}:</strong>
                  <span>${escapeHtml(ans).replace(/\n/g, '<br/>')}</span>
                </div>
              `;
            })
            .join('')}
        </div>
      </div>
    `
    : '';

  return `<!doctype html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <title>${titleText}</title>
  <style>
    @page { size: A4 portrait; margin: 10mm; }
    * { box-sizing: border-box; }
    body {
      font-family: "Vazirmatn", "B Nazanin", "Tahoma", sans-serif;
      color: #111827;
      background: #ffffff;
      margin: 0;
      padding: 0;
      direction: rtl;
      font-size: 13px;
      line-height: 1.7;
    }
    .sheet {
      border: 3px double #111827;
      padding: 10px 14px 16px;
      min-height: 268mm;
      display: flex;
      flex-direction: column;
    }
    .header-band {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      border-bottom: 2px solid #111827;
      padding: 6px 8px 10px;
      background: #f8fafc;
    }
    .uni-logo {
      width: 62px;
      height: 62px;
      object-fit: contain;
      flex-shrink: 0;
    }
    .header-center {
      flex: 1;
      text-align: center;
    }
    .exam-title {
      font-size: 17px;
      font-weight: 800;
      color: #0f172a;
    }
    .exam-sub {
      font-size: 12px;
      color: #334155;
      margin-top: 2px;
    }
    table.meta-table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 0;
    }
    table.meta-table td {
      border: 1.5px solid #111827;
      padding: 5px 9px;
      font-size: 12.5px;
      width: 50%;
    }
    .meta-label {
      font-weight: 700;
      color: #0f172a;
    }
    .meta-row-student td {
      background: #f8fafc;
      padding: 7px 9px;
    }
    .questions-area {
      padding: 14px 6px 8px;
      flex: 1;
    }
    .q-block {
      margin-bottom: 14px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .q-head {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 12px;
    }
    .q-prompt {
      flex: 1;
      font-size: 13px;
      font-weight: 500;
    }
    .q-points {
      font-size: 11.5px;
      font-weight: 700;
      white-space: nowrap;
      color: #1f2937;
    }
    .options-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 4px 18px;
      padding: 6px 18px 2px 0;
      font-size: 12.5px;
    }
    .tf-row {
      display: flex;
      gap: 28px;
      padding: 6px 18px 2px 0;
      font-size: 12.5px;
    }
    .answer-lines {
      margin: 8px 18px 4px 0;
    }
    .answer-lines div {
      height: 22px;
      border-bottom: 1px dashed #9ca3af;
    }
    .sheet-footer {
      border-top: 1px solid #cbd5e1;
      padding-top: 6px;
      display: flex;
      justify-content: space-between;
      font-size: 11px;
      color: #475569;
    }
    .page-break {
      page-break-before: always;
      break-before: page;
    }
    .key-row {
      padding: 8px 6px;
      border-bottom: 1px dashed #cbd5e1;
      break-inside: avoid;
    }
    @media print {
      body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="header-band">
      <img src="${logoUrl}" alt="${uniName}" class="uni-logo" />
      <div class="header-center">
        <div class="exam-title">${titleText}</div>
        ${config.showPoints && totalPoints > 0 ? `<div class="exam-sub">جمع بارم: ${toPersianDigits(Math.round(totalPoints * 100) / 100)} نمره</div>` : ''}
      </div>
      <img src="${logoUrl}" alt="${uniName}" class="uni-logo" />
    </div>

    <table class="meta-table">
      <tr>
        <td><span class="meta-label">نام درس:</span> ${escapeHtml(config.courseName || '................')}</td>
        <td><span class="meta-label">تاریخ امتحان:</span> ${escapeHtml(config.examDate || '................')}</td>
      </tr>
      <tr>
        <td><span class="meta-label">رشته تحصیلی:</span> ${escapeHtml(config.major || '................')}</td>
        <td><span class="meta-label">نام استاد:</span> ${escapeHtml(config.professorName || '................')}</td>
      </tr>
      <tr>
        <td><span class="meta-label">مدت زمان آزمون:</span> ${escapeHtml(config.duration || '................')}</td>
        <td><span class="meta-label">وسایل مجاز برای آزمون:</span> ${escapeHtml(config.allowedItems || '................')}</td>
      </tr>
      <tr class="meta-row-student">
        <td><span class="meta-label">نام و نام خانوادگی دانشجو:</span></td>
        <td><span class="meta-label">شماره دانشجویی:</span></td>
      </tr>
    </table>

    <div class="questions-area">
      ${questionRows || '<p style="color:#64748b;text-align:center;">سوالی انتخاب نشده است.</p>'}
    </div>

    <div class="sheet-footer">
      <span>${uniName}</span>
      <span>موفق و پیروز باشید</span>
      <span>تعداد سوالات: ${toPersianDigits(questions.length)}</span>
    </div>
  </div>
  ${answerKeyRows}
</body>
</html>`;
}

export interface PromotionReportConfig {
  universityName: string;
  universityLogoSrc: string;
  professorName: string;
  promotionWindow: PromotionWindow | null;
  period: 'current' | 'before' | 'after' | 'all';
}

export function buildPromotionReportHtml(
  config: PromotionReportConfig,
  state: FacultyPointsState,
): string {
  const logoUrl = escapeHtml(config.universityLogoSrc || '/university-logo.png');
  const uniName = escapeHtml(config.universityName || 'دانشگاه حضرت معصومه (س)');
  const summary = computePointsSummary(state, {
    promotionWindow: config.promotionWindow,
    period: config.period,
  });

  const periodLabel =
    config.period === 'all'
      ? 'کل سوابق ثبت‌شده'
      : config.period === 'before'
        ? 'پیش از سال ترفیع جاری'
        : config.period === 'after'
          ? 'پس از سال ترفیع جاری'
          : config.promotionWindow
            ? `سال ترفیع جاری (${config.promotionWindow.startLabel} تا ${config.promotionWindow.endLabel})`
            : 'کل سوابق ثبت‌شده';

  const filteredEntries = state.entries.filter((entry) => {
    if (config.period === 'all' || !config.promotionWindow) return true;
    return classifyPromotionPeriod(entry.dateMillis, config.promotionWindow) === config.period;
  });

  const articleSections = FACULTY_ARTICLES.map((art) => {
    const rows = filteredEntries
      .filter((e) => e.article === art.id)
      .sort((a, b) => b.dateMillis - a.dateMillis);

    const rowHtml = rows.length
      ? rows
          .map(
            (e, idx) => `
          <tr>
            <td style="text-align:center;">${toPersianDigits(idx + 1)}</td>
            <td><strong>${escapeHtml(e.category)}</strong>${e.title && e.title !== e.category ? `<br/><span style="font-size:11px;color:#475569;">${escapeHtml(e.title)}</span>` : ''}</td>
            <td style="text-align:center;">${toPersianDigits(persianDate(e.dateMillis))}</td>
            <td style="text-align:center;">${escapeHtml(e.referenceCode || '—')}</td>
            <td style="text-align:center;">${e.status === 'approved' ? 'تأییدشده' : e.status === 'pending' ? 'در حال بررسی' : 'ثبت‌شده'}</td>
            <td style="text-align:center;font-weight:700;">${toPersianDigits(e.score)}</td>
          </tr>`,
          )
          .join('')
      : `<tr><td colspan="6" style="text-align:center;color:#64748b;padding:10px;">موردی در این ماده ثبت نشده است.</td></tr>`;

    return `
      <div class="art-section">
        <div class="art-head">
          <span>${art.number}: ${art.label}</span>
          <span>جمع: ${toPersianDigits(summary.totals[art.id])} از ${toPersianDigits(state.targets[art.id])} امتیاز</span>
        </div>
        <table>
          <thead>
            <tr>
              <th style="width:40px;">ردیف</th>
              <th>عنوان / شرح فعالیت</th>
              <th style="width:92px;">تاریخ</th>
              <th style="width:96px;">شماره مدرک</th>
              <th style="width:82px;">وضعیت</th>
              <th style="width:62px;">امتیاز</th>
            </tr>
          </thead>
          <tbody>${rowHtml}</tbody>
        </table>
      </div>
    `;
  }).join('');

  return `<!doctype html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <title>گزارش امتیازات ترفیع — ${escapeHtml(config.professorName || 'عضو هیئت علمی')}</title>
  <style>
    @page { size: A4 portrait; margin: 12mm; }
    * { box-sizing: border-box; }
    body {
      font-family: "Vazirmatn", "B Nazanin", "Tahoma", sans-serif;
      color: #0f172a;
      direction: rtl;
      margin: 0;
      padding: 0;
      font-size: 12px;
      line-height: 1.6;
    }
    .report-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      border-bottom: 2px solid #0f6a52;
      padding-bottom: 10px;
      margin-bottom: 14px;
    }
    .uni-logo { width: 58px; height: 58px; object-fit: contain; }
    .head-text { text-align: center; flex: 1; }
    .head-text h1 { margin: 0; font-size: 17px; color: #0f6a52; }
    .head-text p { margin: 3px 0 0; font-size: 12px; color: #334155; }
    .summary-grid {
      display: grid;
      grid-template-columns: repeat(5, 1fr);
      gap: 8px;
      margin-bottom: 14px;
    }
    .sum-box {
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 7px 6px;
      text-align: center;
      background: #f8fafc;
    }
    .sum-box strong { display: block; font-size: 16px; color: #0f172a; }
    .sum-box span { font-size: 11px; color: #475569; }
    .sum-total { background: #e8f8f2; border-color: #0f766e; }
    .art-section { margin-bottom: 14px; break-inside: avoid; }
    .art-head {
      display: flex;
      justify-content: space-between;
      background: #f1f5f9;
      border: 1px solid #cbd5e1;
      border-bottom: none;
      padding: 5px 10px;
      font-weight: 700;
      font-size: 12.5px;
    }
    table { width: 100%; border-collapse: collapse; }
    th, td { border: 1px solid #cbd5e1; padding: 5px 7px; font-size: 11.5px; }
    th { background: #f8fafc; font-weight: 700; }
    .signatures {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 16px;
      margin-top: 28px;
      text-align: center;
      break-inside: avoid;
    }
    .sig-box { border-top: 1px solid #334155; padding-top: 6px; font-size: 11.5px; color: #334155; }
    @media print {
      body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    }
  </style>
</head>
<body>
  <div class="report-head">
    <img src="${logoUrl}" alt="${uniName}" class="uni-logo" />
    <div class="head-text">
      <h1>گزارش رسمی امتیازات ترفیع و ارزیابی هیئت علمی</h1>
      <p>${uniName} · ${escapeHtml(config.professorName || 'عضو محترم هیئت علمی')} · ${escapeHtml(periodLabel)}</p>
    </div>
    <div style="font-size:11px;color:#475569;text-align:left;min-width:90px;">
      تاریخ صدور:<br/><strong>${toPersianDigits(persianDate(Date.now()))}</strong>
    </div>
  </div>

  <div class="summary-grid">
    ${FACULTY_ARTICLES.map(
      (art) => `<div class="sum-box"><strong>${toPersianDigits(summary.totals[art.id])}</strong><span>${art.shortLabel}</span></div>`,
    ).join('')}
    <div class="sum-box sum-total"><strong>${toPersianDigits(summary.totalEarned)}</strong><span>جمع کل (هدف ${toPersianDigits(summary.totalTarget)})</span></div>
  </div>

  ${articleSections}

  <div class="signatures">
    <div class="sig-box">امضای عضو هیئت علمی</div>
    <div class="sig-box">تأیید مدیر گروه</div>
    <div class="sig-box">تأیید معاونت آموزشی / کمیته ترفیع</div>
  </div>
</body>
</html>`;
}
