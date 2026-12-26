import type {
  FacultyPointsState,
  QuestionBankItem,
} from '../types';
import {
  type AutoTeachingSummary,
  type PromotionWindow,
  classifyPromotionPeriod,
  isCulturalInCurrentRank,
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

export const DEFAULT_EXAM_INSTRUCTIONS_TITLE =
  'با سلام لطفا قبل از پاسخ به سوال ها به نکات زیر توجه داشته باشید:';

export const DEFAULT_EXAM_INSTRUCTIONS_LINES = [
  'سوال ها را در پاسخنامه به ترتیب بنویسید در صورتی که جواب یک سوال را نمی دانید جای آن را خالی بگذارید.',
  'پاسخ ها به خط خوانا نوشته شود.',
];

export const DEFAULT_QUESTIONS_HEADING = 'سوال ها:';

export interface ExamPaperConfig {
  examTitle: string;
  universityName: string;
  universityLogoSrc: string;
  universityLogoLeftSrc?: string;
  customHeaderImageUrl?: string;
  courseName: string;
  major: string;
  professorName: string;
  examDate: string;
  duration: string;
  allowedItems: string;
  instructionsTitle?: string;
  instructionsLines?: string[];
  attendanceBonusPoints?: number;
  autoScoringNote?: boolean;
  questionsHeading?: string;
  includeAnswerKey: boolean;
  showAnswerLines: boolean;
  showPoints: boolean;
}

const OPTION_LABELS = ['الف', 'ب', 'ج', 'د'];

function formatFaNumber(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return toPersianDigits(rounded);
}

/**
 * Shared pure helper used by HTML, PDF, and Word (.docx) exports so
 * instructions and the auto-generated scoring note are always identical.
 */
export function buildExamInstructionsLines(
  config: ExamPaperConfig,
  questions: QuestionBankItem[],
): string[] {
  const baseLines = (
    config.instructionsLines !== undefined
      ? config.instructionsLines
      : DEFAULT_EXAM_INSTRUCTIONS_LINES
  )
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => (line.startsWith('-') ? line : `-${line}`));

  const shouldAddScoringNote = config.autoScoringNote !== false;
  if (!shouldAddScoringNote || questions.length === 0) {
    return baseLines;
  }

  const validPoints = questions.map((q) =>
    typeof q.points === 'number' && Number.isFinite(q.points) && q.points > 0
      ? Math.round(q.points * 100) / 100
      : 0,
  );
  const sumPoints = Math.round(validPoints.reduce((acc, p) => acc + p, 0) * 100) / 100;
  const bonus =
    typeof config.attendanceBonusPoints === 'number' &&
    Number.isFinite(config.attendanceBonusPoints) &&
    config.attendanceBonusPoints > 0
      ? Math.round(config.attendanceBonusPoints * 100) / 100
      : 0;

  if (sumPoints <= 0 && bonus <= 0) {
    return baseLines;
  }

  const firstPositive = validPoints[0] ?? 0;
  const allEqualPositive =
    firstPositive > 0 && validPoints.every((p) => Math.abs(p - firstPositive) < 0.001);

  if (allEqualPositive && bonus > 0) {
    baseLines.push(
      `- هر سوال ${formatFaNumber(firstPositive)} نمره دارد و ${formatFaNumber(bonus)} نمره برای حضور و فعالیت کلاسی در نظر گرفته شده است.`,
    );
  } else if (allEqualPositive) {
    baseLines.push(`- هر سوال ${formatFaNumber(firstPositive)} نمره دارد.`);
  } else if (sumPoints > 0 && bonus > 0) {
    baseLines.push(
      `- جمع بارم سوالات ${formatFaNumber(sumPoints)} نمره است و ${formatFaNumber(bonus)} نمره برای حضور و فعالیت کلاسی در نظر گرفته شده است.`,
    );
  } else if (sumPoints > 0) {
    baseLines.push(`- جمع بارم سوالات ${formatFaNumber(sumPoints)} نمره است.`);
  } else if (bonus > 0) {
    baseLines.push(`- ${formatFaNumber(bonus)} نمره برای حضور و فعالیت کلاسی در نظر گرفته شده است.`);
  }

  return baseLines;
}

export function buildExamPaperHtml(
  config: ExamPaperConfig,
  questions: QuestionBankItem[],
): string {
  const logoRightUrl = escapeHtml(config.universityLogoSrc || '/university-logo.png');
  const titleText = escapeHtml(
    config.examTitle || 'امتحان پایان نیمسال اول سال تحصیلی ۱۴۰۶–۱۴۰۵',
  );
  const uniName = escapeHtml(config.universityName || 'دانشگاه حضرت معصومه (س)');
  const hasCustomHeader = Boolean(config.customHeaderImageUrl?.startsWith('data:image/'));
  const customHeaderHtml = hasCustomHeader
    ? `<div class="custom-header-wrap"><img src="${escapeHtml(config.customHeaderImageUrl!)}" alt="سربرگ امتحان" class="custom-header-img" /></div>`
    : '';

  const instructionsTitle = escapeHtml(
    config.instructionsTitle !== undefined
      ? config.instructionsTitle.trim()
      : DEFAULT_EXAM_INSTRUCTIONS_TITLE,
  );
  const instructionLines = buildExamInstructionsLines(config, questions);
  const questionsHeading = escapeHtml(
    config.questionsHeading?.trim() || DEFAULT_QUESTIONS_HEADING,
  );

  const originPrefix =
    typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '';

  const instructionsHtml =
    instructionsTitle || instructionLines.length > 0
      ? `<div class="instructions-block">
          ${instructionsTitle ? `<div class="instructions-title">${instructionsTitle}</div>` : ''}
          ${instructionLines
            .map((line) => `<div class="instructions-line">${escapeHtml(line)}</div>`)
            .join('')}
        </div>`
      : '';

  const dense = questions.length >= 9;
  const veryDense = questions.length >= 13;

  const questionRows = questions
    .map((q, idx) => {
      const qNum = toPersianDigits(idx + 1);
      const pts =
        config.showPoints && typeof q.points === 'number' && Number.isFinite(q.points) && q.points > 0
          ? `<span class="q-points">(${formatFaNumber(q.points)} نمره)</span>`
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
                ? '<div></div><div></div>'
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
            <div class="q-prompt"><span class="q-num">${qNum}.</span> ${escapeHtml(q.prompt).replace(/\n/g, '<br/>')}</div>
            ${pts}
          </div>
          ${optionsHtml}
          ${tfHint}
          ${linesHtml}
        </div>
      `;
    })
    .join('');

  const headerBandHtml = hasCustomHeader
    ? `${customHeaderHtml}${config.examTitle ? `<div class="custom-header-sub"><strong>${titleText}</strong></div>` : ''}`
    : `<div class="header-band">
        <div class="logo-slot logo-right">
          <img src="${logoRightUrl}" alt="${uniName}" class="uni-logo" />
        </div>
        <div class="header-center">
          <div class="exam-title">${titleText}</div>
        </div>
        <div class="logo-slot logo-left" aria-hidden="true"></div>
      </div>`;

  return `<!doctype html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <title>${titleText}</title>
  <style>
    @font-face {
      font-family: "Vazirmatn";
      src: url("${originPrefix}/fonts/Vazirmatn-Regular.woff2") format("woff2");
      font-weight: 400;
      font-style: normal;
    }
    @font-face {
      font-family: "Vazirmatn";
      src: url("${originPrefix}/fonts/Vazirmatn-SemiBold.woff2") format("woff2");
      font-weight: 600;
      font-style: normal;
    }
    @font-face {
      font-family: "Vazirmatn";
      src: url("${originPrefix}/fonts/Vazirmatn-Bold.woff2") format("woff2");
      font-weight: 700;
      font-style: normal;
    }
    @font-face {
      font-family: "Vazirmatn";
      src: url("${originPrefix}/fonts/Vazirmatn-ExtraBold.woff2") format("woff2");
      font-weight: 800;
      font-style: normal;
    }
    @page { size: A4 portrait; margin: 7mm; }
    * { box-sizing: border-box; }
    body {
      font-family: "Vazirmatn", "B Nazanin", "Tahoma", sans-serif;
      color: #000000;
      background: #ffffff;
      margin: 0;
      padding: 0;
      direction: rtl;
      font-size: ${veryDense ? '11.5px' : dense ? '12.5px' : '13.5px'};
      line-height: ${veryDense ? '1.55' : dense ? '1.68' : '1.8'};
    }
    .sheet {
      border: 3.5px solid #1f2937;
      padding: 2.5px;
      background: #ffffff;
      min-height: 279mm;
      display: flex;
      flex-direction: column;
    }
    .sheet-inner {
      border: 1.2px solid #000000;
      flex: 1;
      display: flex;
      flex-direction: column;
      background: #ffffff;
    }
    .header-band {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: ${dense ? '7px 16px 6px' : '10px 18px 8px'};
      border-bottom: 3px double #000000;
      background: #ffffff;
    }
    .logo-slot {
      width: 86px;
      display: flex;
      align-items: center;
      flex-shrink: 0;
    }
    .logo-right {
      justify-content: flex-start;
    }
    .logo-left {
      justify-content: flex-end;
    }
    .uni-logo {
      height: ${dense ? '62px' : '72px'};
      width: auto;
      max-width: 78px;
      object-fit: contain;
    }
    .header-center {
      flex: 1;
      text-align: center;
      padding: 0 6px;
    }
    .exam-title {
      font-size: ${dense ? '16.5px' : '18px'};
      font-weight: 800;
      color: #000000;
      line-height: 1.45;
    }
    .custom-header-wrap {
      width: 100%;
      border-bottom: 2px solid #000000;
      padding: 5px 8px;
      text-align: center;
      background: #ffffff;
    }
    .custom-header-img {
      width: 100%;
      max-height: 135px;
      object-fit: contain;
      display: block;
      margin: 0 auto;
    }
    .custom-header-sub {
      text-align: center;
      padding: 5px 10px;
      font-size: 13.5px;
      color: #000000;
      background: #ffffff;
      border-bottom: 2px solid #000000;
    }
    table.meta-table {
      width: 100%;
      border-collapse: collapse;
      table-layout: fixed;
      border-bottom: 2.2px solid #000000;
      background: #ffffff;
    }
    table.meta-table td {
      border: 1.3px solid #1f2937;
      padding: ${dense ? '4px 10px 5px' : '6px 12px 7px'};
      font-size: ${dense ? '12.5px' : '13px'};
      width: 50%;
      color: #000000;
      background: #ffffff;
      vertical-align: middle;
      line-height: 1.45;
    }
    table.meta-table tr.meta-row-student td {
      background: #ffffff;
      height: ${dense ? '48px' : '60px'};
      vertical-align: top;
      padding-top: 7px;
    }
    .meta-label {
      font-weight: 600;
      color: #000000;
    }
    .meta-val {
      font-weight: 800;
      color: #000000;
    }
    .exam-body {
      padding: ${veryDense ? '14px 26px 12px' : dense ? '18px 32px 16px' : '26px 38px 18px'};
      flex: 1;
      display: flex;
      flex-direction: column;
      background: #ffffff;
    }
    .instructions-block {
      margin-bottom: ${veryDense ? '10px' : dense ? '14px' : '20px'};
      color: #000000;
    }
    .instructions-title {
      font-size: ${dense ? '13px' : '14px'};
      font-weight: 800;
      margin-bottom: 4px;
      line-height: 1.65;
    }
    .instructions-line {
      font-size: ${dense ? '12px' : '13px'};
      font-weight: 500;
      margin-right: 12px;
      line-height: ${dense ? '1.65' : '1.8'};
    }
    .questions-heading {
      font-size: ${dense ? '13.5px' : '14.5px'};
      font-weight: 800;
      color: #000000;
      margin: ${dense ? '10px 0 8px' : '16px 0 12px'};
    }
    .questions-list {
      flex: 1;
    }
    .q-block {
      margin-bottom: ${veryDense ? '7px' : dense ? '10px' : '13px'};
      margin-right: ${dense ? '16px' : '24px'};
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .q-head {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 10px;
    }
    .q-prompt {
      flex: 1;
      font-size: ${veryDense ? '11.8px' : dense ? '12.8px' : '13.8px'};
      font-weight: 600;
      color: #000000;
      line-height: ${veryDense ? '1.55' : dense ? '1.7' : '1.85'};
    }
    .q-num {
      font-weight: 700;
      margin-left: 2px;
    }
    .q-points {
      font-size: 11.5px;
      font-weight: 700;
      white-space: nowrap;
      color: #1f2937;
      padding-top: 2px;
    }
    .options-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 3px 16px;
      padding: 4px 20px 2px 0;
      font-size: ${dense ? '11.8px' : '12.8px'};
    }
    .tf-row {
      display: flex;
      gap: 24px;
      padding: 4px 20px 2px 0;
      font-size: ${dense ? '11.8px' : '12.8px'};
    }
    .answer-lines {
      margin: 5px 20px 3px 0;
    }
    .answer-lines div {
      height: 19px;
      border-bottom: 1px dashed #9ca3af;
    }
    .sheet-closing {
      margin-top: auto;
      padding: 14px 28px 14px;
      text-align: left;
      font-size: ${dense ? '12.5px' : '13.5px'};
      font-weight: 700;
      color: #000000;
      background: #ffffff;
    }
    @media print {
      body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="sheet-inner">
      ${headerBandHtml}

      <table class="meta-table">
        <tr>
          <td><span class="meta-label">نام درس:</span> <span class="meta-val">${escapeHtml(config.courseName || '')}</span></td>
          <td><span class="meta-label">تاریخ امتحان:</span> <span class="meta-val">${escapeHtml(config.examDate || '')}</span></td>
        </tr>
        <tr>
          <td><span class="meta-label">رشته تحصیلی:</span> <span class="meta-val">${escapeHtml(config.major || '')}</span></td>
          <td><span class="meta-label">نام استاد:</span> <span class="meta-val">${escapeHtml(config.professorName || '')}</span></td>
        </tr>
        <tr>
          <td><span class="meta-label">مدت زمان آزمون:</span> <span class="meta-val">${escapeHtml(config.duration || '')}</span></td>
          <td><span class="meta-label">وسایل مجاز برای آزمون:</span> <span class="meta-val">${escapeHtml(config.allowedItems || '-------')}</span></td>
        </tr>
        <tr class="meta-row-student">
          <td><span class="meta-label">نام و نام خانوادگی دانشجو:</span></td>
          <td><span class="meta-label">شماره دانشجویی:</span></td>
        </tr>
      </table>

      <div class="exam-body">
        ${instructionsHtml}
        <div class="questions-heading">${questionsHeading}</div>
        <div class="questions-list">
          ${questionRows || '<p style="color:#64748b;text-align:center;">سوالی انتخاب نشده است.</p>'}
        </div>
      </div>

      <div class="sheet-closing">آرزوی موفقیت همه شما دانشجویان.</div>
    </div>
  </div>
</body>
</html>`;
}

export interface PromotionReportConfig {
  universityName: string;
  universityLogoSrc: string;
  professorName: string;
  faculty?: string;
  department?: string;
  employmentType?: string;
  academicRank?: string;
  currentGrade?: string;
  lastPromotionDate?: string;
  requestedGrade?: string;
  promotionWindow: PromotionWindow | null;
  period: 'current' | 'before' | 'after' | 'all';
  autoTeaching?: AutoTeachingSummary;
}

function splitJalali(jalaliStr?: string): [string, string, string] {
  if (!jalaliStr?.trim()) return ['', '', ''];
  const parts = jalaliStr.trim().split('/');
  if (parts.length !== 3) return ['', '', ''];
  return [toPersianDigits(parts[2]), toPersianDigits(parts[1]), toPersianDigits(parts[0])];
}

function padRows<T>(items: T[], minRows: number): Array<T | null> {
  const out: Array<T | null> = [...items];
  while (out.length < minRows) out.push(null);
  return out;
}

export function buildPromotionReportHtml(
  config: PromotionReportConfig,
  state: FacultyPointsState,
): string {
  const logoUrl = escapeHtml(config.universityLogoSrc || '/university-logo.png');
  const uniName = escapeHtml(config.universityName || 'دانشگاه حضرت معصومه(س)');

  const filteredEntries = state.entries.filter((entry) => {
    if (entry.article === 'cultural') {
      if (config.period === 'all') return true;
      return isCulturalInCurrentRank(entry, config.academicRank);
    }
    if (config.period === 'all' || !config.promotionWindow) return true;
    return classifyPromotionPeriod(entry.dateMillis, config.promotionWindow) === config.period;
  });

  const culturalEntries = filteredEntries.filter((e) => e.article === 'cultural');
  const eduManualEntries = filteredEntries.filter((e) => e.article === 'educational');
  const researchEntries = filteredEntries.filter(
    (e) => e.article === 'research' && e.researchKind !== 'technology',
  );
  const techEntries = filteredEntries.filter(
    (e) => e.article === 'research' && e.researchKind === 'technology',
  );
  const execEntries = filteredEntries.filter((e) => e.article === 'executive');

  // Academic year label
  const acadYear = config.promotionWindow
    ? `${toPersianDigits(config.promotionWindow.startDate.split('/')[0])}–${toPersianDigits(config.promotionWindow.endDate.split('/')[0])}`
    : toPersianDigits(persianDate(Date.now()).split('/')[0]);

  // Article 1 rows (exact 4 rows matching original form: numbered 1, 2, then blank rows)
  const art1Rows = padRows(culturalEntries, 4)
    .map((e, idx) => {
      const rowLabel = e || idx < 2 ? toPersianDigits(idx + 1) : '';
      if (!e) {
        return `<tr class="data-row"><td class="c">${rowLabel}</td><td></td><td></td><td></td><td></td><td></td><td></td></tr>`;
      }
      const titleText = escapeHtml(e.category || e.title);
      const descText = escapeHtml(e.note || (e.title !== e.category ? e.title : ''));
      const dateTxt = toPersianDigits(persianDate(e.dateMillis));
      const approverTxt = escapeHtml(e.approver || '');
      const collabTxt = escapeHtml(e.collaborators || config.professorName || '');
      return `<tr class="data-row">
        <td class="c">${rowLabel}</td>
        <td>${titleText}</td>
        <td>${descText}</td>
        <td class="c">${dateTxt}</td>
        <td class="c">${approverTxt}</td>
        <td>${collabTxt}</td>
        <td class="c b"></td>
      </tr>`;
    })
    .join('');

  // Article 2 combined rows (auto from Hozorban + manual educational entries)
  interface EduRow {
    title: string;
    location: string;
    degreeLevel: 'associate' | 'bachelor' | 'master' | 'phd';
    credits: string;
    note?: string;
    score?: string;
    semesterHalf: 'first' | 'second';
  }
  const autoItems = config.autoTeaching?.items ?? [];
  const combinedEdu: EduRow[] = [
    ...autoItems.map((c) => ({
      title: c.multiplier === 2 ? `${c.title} (${toPersianDigits(c.studentCount)} دانشجو · ضریب ۲)` : c.title,
      location: c.teachingLocation || config.universityName || 'دانشگاه حضرت معصومه(س)',
      degreeLevel: c.degreeLevel,
      credits:
        c.multiplier === 2
          ? `${toPersianDigits(c.baseCredits)}×۲ = ${toPersianDigits(c.effectiveCredits)}`
          : toPersianDigits(c.baseCredits),
      score: '',
      semesterHalf: c.semesterHalf,
    })),
    ...eduManualEntries.map((e) => ({
      title: e.title,
      location: e.teachingLocation || config.universityName || '',
      degreeLevel: e.degreeLevel || 'bachelor',
      credits: e.credits ? toPersianDigits(e.credits) : '',
      score: '',
      semesterHalf: e.semesterHalf || 'first',
    })),
  ];

  const renderEduTable = (half: 'first' | 'second') => {
    const items = combinedEdu.filter((r) => r.semesterHalf === half);
    return padRows(items, 3)
      .map((r, idx) => {
        if (!r) {
          return `<tr class="data-row"><td class="c">${toPersianDigits(idx + 1)}</td><td></td><td></td><td class="c"></td><td class="c"></td><td class="c"></td><td class="c"></td><td class="c"></td><td class="c"></td></tr>`;
        }
        return `<tr class="data-row">
          <td class="c">${toPersianDigits(idx + 1)}</td>
          <td>${escapeHtml(r.title)}</td>
          <td class="c">${escapeHtml(r.location)}</td>
          <td class="c b">${r.degreeLevel === 'associate' ? '✓' : ''}</td>
          <td class="c b">${r.degreeLevel === 'bachelor' ? '✓' : ''}</td>
          <td class="c b">${r.degreeLevel === 'master' ? '✓' : ''}</td>
          <td class="c b">${r.degreeLevel === 'phd' ? '✓' : ''}</td>
          <td class="c b">${r.credits}</td>
          <td class="c b">${r.score ?? ''}</td>
        </tr>`;
      })
      .join('');
  };

  // Article 3 Research Matrix Columns (exact order from original PDF Page 3)
  const bookCols = [
    { id: 'book_author', label: 'تالیف یا تصنیف' },
    { id: 'book_reprint', label: 'تجدید چاپ' },
    { id: 'book_review', label: 'بررسی، نقد و ویرایش' },
    { id: 'book_critical', label: 'تصحیح انتقادی' },
    { id: 'book_translation', label: 'ترجمه (علوم انسانی)' },
  ];
  const journalCols = [
    { id: 'journal_isc', label: 'علمی - پژوهشی' },
    { id: 'journal_promo', label: 'علمی - ترویجی' },
    { id: 'journal_review', label: 'مروری' },
    { id: 'journal_thesis', label: 'مستخرج از پایان‌نامه' },
  ];
  const confCols = [
    { id: 'conf_full', label: 'مقاله کامل' },
    { id: 'conf_abstract', label: 'خلاصه مقاله' },
  ];
  const otherResCols = [
    { id: 'thesis_supervision', label: 'راهنمایی و مشاوره<br/>پایان‌نامه‌ها' },
    { id: 'scientific_report', label: 'گزارش علمی یا تحلیلی' },
    { id: 'peer_review', label: 'داوری و نظارت بر<br/>فعالیت‌های پژوهشی' },
    { id: 'artistic_work', label: 'اثر بدیع و ارزنده هنری' },
    { id: 'patent', label: 'اختراع و اکتشاف' },
    { id: 'other', label: 'سایر موارد' },
  ];
  const allResColIds = [
    ...bookCols.map((c) => c.id),
    ...journalCols.map((c) => c.id),
    ...confCols.map((c) => c.id),
    ...otherResCols.map((c) => c.id),
  ];

  const art3Rows = padRows(researchEntries, 5)
    .map((e, idx) => {
      const cells = allResColIds
        .map((id) => {
          if (!e) return '<td class="c"></td>';
          const matched = (e.researchSubType || (e.category.includes('پژوهشی') ? 'journal_isc' : 'other')) === id;
          return `<td class="c b">${matched ? '✓' : ''}</td>`;
        })
        .join('');
      if (!e) {
        return `<tr class="data-row-res"><td class="c">${toPersianDigits(idx + 1)}</td><td></td><td></td>${cells}<td></td></tr>`;
      }
      return `<tr class="data-row-res">
        <td class="c">${toPersianDigits(idx + 1)}</td>
        <td>${escapeHtml(e.title)}</td>
        <td class="c">${escapeHtml(e.trackingCode || e.referenceCode || '')}</td>
        ${cells}
        <td class="c b"></td>
      </tr>`;
    })
    .join('');

  // Article 3 Technology rows (Page 4)
  const techRows = padRows(techEntries, 4)
    .map((e, idx) => {
      if (!e) {
        return `<tr class="data-row-lg"><td class="c">${toPersianDigits(idx + 1)}</td><td></td><td></td><td></td><td></td><td></td></tr>`;
      }
      return `<tr class="data-row-lg">
        <td class="c">${toPersianDigits(idx + 1)}</td>
        <td>${escapeHtml(e.title)}</td>
        <td>${escapeHtml(e.note || e.category)}</td>
        <td class="c">${toPersianDigits(persianDate(e.dateMillis))}</td>
        <td class="c">${escapeHtml(e.approver || '')}</td>
        <td class="c b"></td>
      </tr>`;
    })
    .join('');

  // Article 4 Executive Matrix Columns (exact order & wording from original PDF Page 5)
  const execCols = [
    { id: 'conf_secretary', label: 'دبیری همایش‌های علمی' },
    { id: 'scientific_pole', label: 'عضویت در هسته‌های علمی<br/>قطب‌های علمی کشور' },
    { id: 'editorial_board', label: 'مدیر مسئولی، سردبیری، عضویت<br/>در هیات تحریریه نشریات علمی' },
    { id: 'workshop_exhibition', label: 'برپایی کارگاه آموزشی<br/>و نمایشگاه پژوهشی' },
    { id: 'website_design', label: 'طراحی و راه‌اندازی<br/>سایت کامپیوتری' },
    { id: 'univ_ministry_exec', label: 'امور اجرایی دانشگاهها<br/>و ستاد وزارت' },
    { id: 'msrt_committee', label: 'عضویت در کمیته‌های<br/>وزارت علوم' },
    { id: 'park_council', label: 'عضویت در شورای پارک‌ها /<br/>مراکز رشد' },
    { id: 'other', label: 'سایر خدمات' },
  ];

  const art4Rows = padRows(execEntries, 3)
    .map((e, idx) => {
      const rowLabel = e || idx < 2 ? toPersianDigits(idx + 1) : '';
      const cells = execCols
        .map((c) => {
          if (!e) return '<td class="c"></td>';
          const matched = (e.executiveSubType || 'other') === c.id;
          return `<td class="c b">${matched ? '✓' : ''}</td>`;
        })
        .join('');
      if (!e) {
        return `<tr class="data-row-exec"><td class="c">${rowLabel}</td><td></td>${cells}<td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td></tr>`;
      }
      const [od, om, oy] = splitJalali(e.orderDate);
      const [ed, em, ey] = splitJalali(e.endDate);
      return `<tr class="data-row-exec">
        <td class="c">${rowLabel}</td>
        <td>${escapeHtml(e.title)}</td>
        ${cells}
        <td>${escapeHtml(e.collaborators || config.professorName || '')}</td>
        <td class="c">${escapeHtml(e.location || '')}</td>
        <td class="c">${escapeHtml(e.orderNumber || e.referenceCode || '')}</td>
        <td class="c">${od}</td>
        <td class="c">${om}</td>
        <td class="c">${oy}</td>
        <td class="c">${ed}</td>
        <td class="c">${em}</td>
        <td class="c">${ey}</td>
        <td class="c">${e.durationMonths ? toPersianDigits(e.durationMonths) : ''}</td>
        <td class="c b"></td>
      </tr>`;
    })
    .join('');

  return `<!doctype html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <title>برگه درخواست ترفیع اعضای هیات علمی — ${escapeHtml(config.professorName || '')}</title>
  <style>
    @font-face {
      font-family: "Vazirmatn";
      src: url("${typeof window !== 'undefined' ? window.location.origin : ''}/fonts/Vazirmatn-Regular.woff2") format("woff2");
      font-weight: 400;
      font-style: normal;
    }
    @font-face {
      font-family: "Vazirmatn";
      src: url("${typeof window !== 'undefined' ? window.location.origin : ''}/fonts/Vazirmatn-SemiBold.woff2") format("woff2");
      font-weight: 600;
      font-style: normal;
    }
    @font-face {
      font-family: "Vazirmatn";
      src: url("${typeof window !== 'undefined' ? window.location.origin : ''}/fonts/Vazirmatn-Bold.woff2") format("woff2");
      font-weight: 700;
      font-style: normal;
    }
    @font-face {
      font-family: "Vazirmatn";
      src: url("${typeof window !== 'undefined' ? window.location.origin : ''}/fonts/Vazirmatn-ExtraBold.woff2") format("woff2");
      font-weight: 800;
      font-style: normal;
    }
    @page { size: A4 landscape; margin: 9mm 10mm; }
    * { box-sizing: border-box; }
    html, body {
      font-family: "Vazirmatn", "B Nazanin", "Tahoma", sans-serif;
      color: #000000;
      background: #ffffff;
      direction: rtl;
      margin: 0;
      padding: 0;
      font-size: 11px;
      line-height: 1.55;
      unicode-bidi: embed;
    }
    .page {
      width: 1060px;
      min-height: 708px;
      display: flex;
      flex-direction: column;
      justify-content: flex-start;
      position: relative;
      padding: 18px 20px 14px;
      background: #ffffff;
      margin: 0 auto;
    }
    .page-break {
      page-break-before: always;
      break-before: page;
    }
    .p1-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 14px;
      margin-bottom: 18px;
    }
    .logo-slot {
      width: 210px;
      display: flex;
      align-items: center;
      justify-content: flex-start;
    }
    .uni-logo {
      width: 62px;
      height: 62px;
      object-fit: contain;
    }
    .p1-title {
      flex: 1;
      text-align: center;
      padding: 0 10px;
    }
    .p1-title h1 {
      margin: 0 0 6px;
      font-size: 17px;
      font-weight: 800;
      line-height: 1.45;
      color: #000;
    }
    .p1-title h2 {
      margin: 0;
      font-size: 14.5px;
      font-weight: 700;
      line-height: 1.45;
      color: #000;
    }
    .sec-box {
      border: 1.2px solid #000;
      padding: 8px 14px 10px;
      width: 210px;
      font-size: 10.5px;
      line-height: 1.9;
      text-align: right;
    }
    .sec-box-note {
      font-size: 9px;
      color: #334155;
      text-align: center;
      margin-top: 2px;
      line-height: 1.5;
    }
    .art-header {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 12px;
      margin: 14px 0 6px;
    }
    .art-title {
      color: #b91c1c;
      font-weight: 800;
      font-size: 13px;
      line-height: 1.55;
      margin: 0;
    }
    .art-note {
      font-size: 10px;
      font-weight: 600;
      color: #334155;
      line-height: 1.5;
    }
    .art-sub {
      font-size: 10.5px;
      margin: 0 0 7px;
      color: #111111;
      line-height: 1.65;
    }
    .highlight {
      background: #fef08a;
      padding: 1px 5px;
      font-weight: 700;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      table-layout: fixed;
      margin-bottom: 6px;
    }
    th, td {
      border: 1px solid #000000;
      padding: 6px 6px 7px;
      font-size: 10px;
      vertical-align: middle;
      line-height: 1.5;
      word-wrap: break-word;
    }
    th {
      background: #f1f5f9;
      font-weight: 700;
      text-align: center;
    }
    .faculty-info {
      border: 2px solid #000;
      margin-bottom: 18px;
    }
    .faculty-info th {
      background: #ffffff;
      font-size: 10.5px;
      height: 36px;
      border-bottom: 1.5px solid #000;
    }
    .faculty-info td {
      height: 38px;
      text-align: center;
      font-weight: 700;
      font-size: 10.8px;
    }
    .data-row td { height: 48px; }
    .data-row-lg td { height: 60px; }
    .data-row-res td { height: 46px; }
    .data-row-exec td { height: 46px; }
    .c { text-align: center; }
    .b { font-weight: 700; }
    th.v-head {
      position: relative;
      height: 132px;
      padding: 0;
      background: #f1f5f9;
      vertical-align: middle;
      overflow: hidden;
    }
    .v-label {
      position: absolute;
      left: 50%;
      top: 50%;
      width: 124px;
      transform: translate(-50%, -50%) rotate(-90deg);
      transform-origin: center center;
      text-align: center;
      font-size: 8.6px;
      font-weight: 700;
      line-height: 1.25;
      color: #000000;
      white-space: nowrap;
      direction: rtl;
    }
    th.v-head-exec {
      height: 158px;
    }
    th.v-head-exec .v-label {
      width: 148px;
      font-size: 8.3px;
      line-height: 1.3;
      white-space: normal;
    }
    .sum-row td {
      height: 34px;
      background: #fafafa;
      font-size: 10.5px;
    }
    .sig-row td {
      height: 78px;
      vertical-align: top;
      text-align: center;
      font-weight: 700;
      padding-top: 10px;
      font-size: 10.8px;
    }
    .sig-row-exec td {
      height: 60px;
      vertical-align: top;
      text-align: center;
      font-weight: 700;
      padding-top: 9px;
      font-size: 10.5px;
    }
    .footnote {
      font-size: 9.2px;
      color: #475569;
      margin-top: 4px;
      line-height: 1.5;
    }
    .page-num {
      margin-top: auto;
      text-align: center;
      font-size: 11px;
      font-weight: 700;
      padding-top: 10px;
      color: #111;
    }
    .p5-bottom {
      display: flex;
      gap: 22px;
      align-items: stretch;
      margin-top: 14px;
    }
    .p5-summary {
      width: 340px;
      flex-shrink: 0;
    }
    .p5-summary table {
      border: 1.6px solid #000;
      margin-bottom: 0;
    }
    .p5-summary td {
      padding: 4px 8px;
      font-size: 9.6px;
      height: 24px;
      line-height: 1.35;
    }
    .p5-opinion {
      flex: 1;
      padding: 16px 14px;
      font-size: 11.2px;
      line-height: 2.25;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    .cb {
      display: inline-block;
      width: 13px;
      height: 13px;
      border: 1.2px solid #000;
      vertical-align: middle;
      margin: 0 4px;
    }
    .outer-frame {
      border: 1.6px solid #000;
    }
    @media print {
      .page { width: auto; min-height: 186mm; padding: 0; }
      body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    }
  </style>
</head>
<body>

  <!-- PAGE 1: Header + Article 1 (Cultural) -->
  <div class="page">
    <div class="p1-top">
      <div class="logo-slot">
        <img src="${logoUrl}" alt="${uniName}" class="uni-logo" />
      </div>
      <div class="p1-title">
        <h1>برگه درخواست ترفیع اعضای هیات علمی</h1>
        <h2>${uniName}</h2>
      </div>
      <div class="sec-box">
        <div>شماره: ........................</div>
        <div>تاریخ: ........................</div>
        <div class="sec-box-note">(ثبت شده توسط دبیرخانه)</div>
      </div>
    </div>

    <table class="faculty-info">
      <colgroup>
        <col style="width:17%;" />
        <col style="width:13%;" />
        <col style="width:13%;" />
        <col style="width:10%;" />
        <col style="width:9%;" />
        <col style="width:9%;" />
        <col style="width:17%;" />
        <col style="width:12%;" />
      </colgroup>
      <thead>
        <tr>
          <th>نام و نام خانوادگی</th>
          <th>دانشکده</th>
          <th>گروه آموزشی</th>
          <th>نوع استخدام</th>
          <th>مرتبه</th>
          <th>پایه فعلی</th>
          <th>تاریخ آخرین ترفیع اخذ شده</th>
          <th>پایه درخواستی جدید</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>${escapeHtml(config.professorName || '')}</td>
          <td>${escapeHtml(config.faculty || '')}</td>
          <td>${escapeHtml(config.department || '')}</td>
          <td>${escapeHtml(config.employmentType || '')}</td>
          <td>${escapeHtml(config.academicRank || '')}</td>
          <td>${escapeHtml(config.currentGrade ? toPersianDigits(config.currentGrade) : '')}</td>
          <td>${escapeHtml(config.lastPromotionDate ? toPersianDigits(config.lastPromotionDate) : '')}</td>
          <td>${escapeHtml(config.requestedGrade ? toPersianDigits(config.requestedGrade) : '')}</td>
        </tr>
      </tbody>
    </table>

    <div class="art-header">
      <div class="art-title">ماده (۱) - فرهنگی</div>
      <div class="art-note">${config.academicRank ? `تجمیعی مرتبه «${escapeHtml(config.academicRank)}» — حداقل ۱۰ امتیاز در هر مرتبه` : 'تجمیعی در مرتبه فعلی — حداقل ۱۰ امتیاز در هر مرتبه'}</div>
    </div>

    <table class="outer-frame">
      <colgroup>
        <col style="width:42px;" />
        <col style="width:22%;" />
        <col style="width:23%;" />
        <col style="width:10%;" />
        <col style="width:12%;" />
        <col style="width:19%;" />
        <col style="width:10%;" />
      </colgroup>
      <thead>
        <tr>
          <th>ردیف</th>
          <th>عنوان پیوست فرهنگی / عنوان فعالیت و همکاری موثر در اجرای امور فرهنگی</th>
          <th>شرح فعالیت</th>
          <th>تاریخ انجام فعالیت</th>
          <th>مرجع تأیید کننده</th>
          <th>نام متقاضی و همکاران به ترتیب اولویت ثبت شده</th>
          <th>امتیاز<br/>کمیته ترفیعات</th>
        </tr>
      </thead>
      <tbody>
        ${art1Rows}
        <tr class="sum-row">
          <td colspan="6" style="font-weight:700;text-align:right;padding-right:12px;">جمع امتیازات</td>
          <td class="c b"></td>
        </tr>
        <tr class="sig-row">
          <td colspan="2">امضاء عضو هیات علمی</td>
          <td colspan="2">تائید مدیر گروه</td>
          <td colspan="3">تائید معاونت فرهنگی دانشگاه</td>
        </tr>
      </tbody>
    </table>
    <div class="page-num">۱</div>
  </div>

  <!-- PAGE 2: Article 2 (Educational) -->
  <div class="page page-break">
    <div class="art-header" style="margin-top:0;">
      <div class="art-title">ماده (۲) - آموزشی</div>
    </div>
    <p class="art-sub"><strong>الف -</strong> دروس ارائه شده، پروژه‌های کارشناسی و سمینارهائی که در <strong>نیمسال اول</strong> سال تحصیلی ${acadYear} خاتمه یافته در این جدول قید شود.</p>
    <table class="outer-frame">
      <colgroup>
        <col style="width:42px;" />
        <col style="width:31%;" />
        <col style="width:19%;" />
        <col style="width:6.2%;" />
        <col style="width:6.8%;" />
        <col style="width:6.2%;" />
        <col style="width:5.8%;" />
        <col style="width:10%;" />
        <col style="width:11%;" />
      </colgroup>
      <thead>
        <tr>
          <th rowspan="2">ردیف</th>
          <th rowspan="2">نام درس، پروژه کارشناسی<br/>یا سمینار</th>
          <th rowspan="2">محل تدریس</th>
          <th colspan="4">مقطع تدریس</th>
          <th rowspan="2">تعداد واحد</th>
          <th rowspan="2">امتیاز کمیته<br/>ترفیعات</th>
        </tr>
        <tr>
          <th>کاردانی</th>
          <th>کارشناسی</th>
          <th>ک. ارشد</th>
          <th>دکتری</th>
        </tr>
      </thead>
      <tbody>${renderEduTable('first')}</tbody>
    </table>

    <p class="art-sub" style="margin-top:16px;"><strong>ب -</strong> دروس ارائه شده، پروژه‌های کارشناسی و سمینارهائی که در <strong>نیمسال دوم</strong> سال تحصیلی ${acadYear} خاتمه یافته در این جدول قید شود.</p>
    <table class="outer-frame">
      <colgroup>
        <col style="width:42px;" />
        <col style="width:31%;" />
        <col style="width:19%;" />
        <col style="width:6.2%;" />
        <col style="width:6.8%;" />
        <col style="width:6.2%;" />
        <col style="width:5.8%;" />
        <col style="width:10%;" />
        <col style="width:11%;" />
      </colgroup>
      <thead>
        <tr>
          <th rowspan="2">ردیف</th>
          <th rowspan="2">نام درس، پروژه کارشناسی<br/>یا سمینار</th>
          <th rowspan="2">محل تدریس</th>
          <th colspan="4">مقطع تدریس</th>
          <th rowspan="2">تعداد واحد</th>
          <th rowspan="2">امتیاز کمیته<br/>ترفیعات</th>
        </tr>
        <tr>
          <th>کاردانی</th>
          <th>کارشناسی</th>
          <th>ک. ارشد</th>
          <th>دکتری</th>
        </tr>
      </thead>
      <tbody>
        ${renderEduTable('second')}
        <tr class="sum-row">
          <td colspan="7" style="text-align:left;padding-left:10px;font-weight:700;">جمع امتیازات</td>
          <td class="c b">${config.autoTeaching ? toPersianDigits(config.autoTeaching.totalEffectiveCredits) : ''}</td>
          <td class="c b"></td>
        </tr>
        <tr class="sig-row">
          <td colspan="3">امضاء عضو هیات علمی</td>
          <td colspan="3">تایید مدیر گروه</td>
          <td colspan="3">تایید مدیر آموزش / معاونت آموزش و پژوهش دانشگاه</td>
        </tr>
      </tbody>
    </table>
    <div class="footnote">یادآوری: تعداد واحدهای تدریس به‌صورت خودکار از بخش حضوربان استخراج شده و برای کلاس‌های با ۴۰ دانشجو و بیشتر، ضریب ۲ اعمال شده است.</div>
    <div class="page-num">۲</div>
  </div>

  <!-- PAGE 3: Article 3 (Research) -->
  <div class="page page-break">
    <div class="art-header" style="margin-top:0;">
      <div class="art-title">ماده (۳) - پژوهشی</div>
    </div>
    <p class="art-sub">جدول مربوط به مقالات، کتب تالیفی و تصنیفی منتشره، طرح تحقیقاتی، گزارش علمی یا تحلیلی و سایر موارد پژوهشی مندرج در ماده ۳ آئین‌نامه ارتقاء <span class="highlight">(در سامانه پژوهش ثبت گردد)</span></p>
    <table class="outer-frame">
      <colgroup>
        <col style="width:4%;" />
        <col style="width:21%;" />
        <col style="width:8.5%;" />
        ${allResColIds.map(() => `<col style="width:3.5%;" />`).join('')}
        <col style="width:7%;" />
      </colgroup>
      <thead>
        <tr>
          <th rowspan="3" style="white-space:nowrap;font-size:9px;padding:2px 1px;">ردیف</th>
          <th rowspan="3">عنوان فعالیت پژوهشی<br/><span style="font-weight:400;font-size:9px;">(عنوان مقاله، کتاب، طرح تحقیقاتی و...)</span></th>
          <th rowspan="3">کدرهگیری<br/>سامانه</th>
          <th colspan="17">نوع فعالیت پژوهشی</th>
          <th rowspan="3">امتیاز<br/>کمیته<br/>ترفیعات</th>
        </tr>
        <tr>
          <th colspan="5">کتاب</th>
          <th colspan="4">مجله</th>
          <th colspan="2">کنفرانس</th>
          ${otherResCols.map((c) => `<th rowspan="2" class="v-head"><div class="v-label" style="white-space:normal;">${c.label}</div></th>`).join('')}
        </tr>
        <tr>
          ${bookCols.map((c) => `<th class="v-head"><div class="v-label">${c.label}</div></th>`).join('')}
          ${journalCols.map((c) => `<th class="v-head"><div class="v-label">${c.label}</div></th>`).join('')}
          ${confCols.map((c) => `<th class="v-head"><div class="v-label">${c.label}</div></th>`).join('')}
        </tr>
      </thead>
      <tbody>
        ${art3Rows}
        <tr class="sig-row">
          <td colspan="4">امضاء عضو هیات علمی</td>
          <td colspan="9">تایید مدیر گروه</td>
          <td colspan="8">تایید مدیر پژوهش / معاونت آموزش و پژوهش دانشگاه</td>
        </tr>
      </tbody>
    </table>
    <div class="page-num">۳</div>
  </div>

  <!-- PAGE 4: Article 3 (Technology) -->
  <div class="page page-break">
    <div class="art-header" style="margin-top:0;">
      <div class="art-title">ماده (۳) - فناوری</div>
    </div>
    <p class="art-sub">جدول مربوط به ایده پذیرفته‌شده، داشتن محصول یا خدمت نوآور، داشتن شرکت دانش‌بنیان، برپایی نمایشگاه استانی و ملی، برگزاری اردو و بازدید، و سایر موارد فناوری مندرج در ماده ۳ آئین‌نامه ارتقاء</p>
    <table class="outer-frame">
      <colgroup>
        <col style="width:42px;" />
        <col style="width:30%;" />
        <col style="width:26%;" />
        <col style="width:12%;" />
        <col style="width:16%;" />
        <col style="width:11%;" />
      </colgroup>
      <thead>
        <tr>
          <th>ردیف</th>
          <th>عنوان فعالیت فناورانه<br/><span style="font-weight:400;font-size:9.2px;">(ایده پذیرفته‌شده، داشتن محصول یا خدمت نوآور، داشتن شرکت دانش‌بنیان، .....)</span></th>
          <th>شرح فعالیت</th>
          <th>تاریخ انجام</th>
          <th>مرجع تایید کننده</th>
          <th>امتیاز<br/>کمیته ترفیعات</th>
        </tr>
      </thead>
      <tbody>
        ${techRows}
        <tr class="sig-row">
          <td colspan="2">امضاء عضو هیات علمی</td>
          <td colspan="2">تایید مدیر گروه</td>
          <td colspan="2">تایید مدیر ارتباط با صنعت / معاونت آموزش و پژوهش دانشگاه</td>
        </tr>
      </tbody>
    </table>
    <div class="page-num">۴</div>
  </div>

  <!-- PAGE 5: Article 4 (Executive) + Summary + Committee Decision -->
  <div class="page page-break">
    <div class="art-header" style="margin-top:0;">
      <div class="art-title">ماده (۴) - فعالیت‌های علمی-اجرایی <span style="color:#000;font-weight:600;font-size:10.5px;">مندرج در موضوع ماده (۴) آئین‌نامه ارتقاء (ارائه تصویر احکام جدید الزامی است)</span></div>
    </div>
    <table class="outer-frame">
      <colgroup>
        <col style="width:3.6%;" />
        <col style="width:11.4%;" />
        ${execCols.map(() => `<col style="width:3.8%;" />`).join('')}
        <col style="width:9.8%;" />
        <col style="width:8.8%;" />
        <col style="width:5.2%;" />
        <col style="width:2.7%;" />
        <col style="width:2.7%;" />
        <col style="width:3.4%;" />
        <col style="width:2.7%;" />
        <col style="width:2.7%;" />
        <col style="width:3.4%;" />
        <col style="width:3.6%;" />
        <col style="width:5.8%;" />
      </colgroup>
      <thead>
        <tr>
          <th rowspan="3" style="white-space:nowrap;font-size:8.5px;padding:2px 1px;">ردیف</th>
          <th rowspan="3">عنوان فعالیت</th>
          <th colspan="9">نوع فعالیت</th>
          <th rowspan="3">نام متقاضی و<br/>همکاران به ترتیب<br/>مشارکت</th>
          <th rowspan="3">محل انجام<br/>فعالیت</th>
          <th colspan="4">مشخصات حکم ابلاغ شده</th>
          <th colspan="3" rowspan="2">تاریخ اتمام<br/>فعالیت</th>
          <th rowspan="3" style="font-size:8.5px;">مدت به<br/>ماه</th>
          <th rowspan="3" style="font-size:8.5px;white-space:nowrap;">امتیاز<br/>کمیته<br/>ترفیعات</th>
        </tr>
        <tr>
          ${execCols.map((c) => `<th rowspan="2" class="v-head v-head-exec"><div class="v-label">${c.label}</div></th>`).join('')}
          <th rowspan="2" style="font-size:9px;">شماره</th>
          <th colspan="3" style="font-size:9px;">تاریخ</th>
        </tr>
        <tr>
          <th style="font-size:8.5px;padding:3px 1px;">روز</th>
          <th style="font-size:8.5px;padding:3px 1px;">ماه</th>
          <th style="font-size:8.5px;padding:3px 1px;">سال</th>
          <th style="font-size:8.5px;padding:3px 1px;">روز</th>
          <th style="font-size:8.5px;padding:3px 1px;">ماه</th>
          <th style="font-size:8.5px;padding:3px 1px;">سال</th>
        </tr>
      </thead>
      <tbody>
        ${art4Rows}
        <tr class="sig-row-exec">
          <td colspan="11">امضاء عضو هیات علمی</td>
          <td colspan="11">تایید مدیر گروه</td>
        </tr>
      </tbody>
    </table>

    <div class="p5-bottom">
      <div class="p5-summary">
        <table>
          <colgroup>
            <col style="width:74%;" />
            <col style="width:26%;" />
          </colgroup>
          <tbody>
            <tr><td>امتیاز ماده (۱)</td><td class="c b"></td></tr>
            <tr><td>امتیاز ماده (۲)</td><td class="c b"></td></tr>
            <tr><td class="b">امتیاز ماده (۳)</td><td class="c b"></td></tr>
            <tr><td style="padding-right:18px;">مقاله معتبر</td><td class="c"></td></tr>
            <tr><td style="padding-right:18px;">سایر فعالیت‌های پژوهشی</td><td class="c"></td></tr>
            <tr><td style="padding-right:18px;">فعالیت‌های فناوری</td><td class="c"></td></tr>
            <tr><td>امتیاز ماده (۴)</td><td class="c b"></td></tr>
            <tr style="background:#f1f5f9;"><td class="b" style="font-size:8.8px;">جمع امتیازات لازم (فرهنگی، آموزشی، پژوهشی و علمی-اجرایی)</td><td class="c b"></td></tr>
            <tr><td>امتیاز ذخیره پژوهشی ۲ سال قبل</td><td class="c">${state.reservedResearch2YearsAgo !== undefined ? toPersianDigits(state.reservedResearch2YearsAgo) : ''}</td></tr>
            <tr><td>امتیاز ذخیره پژوهشی ۱ سال قبل</td><td class="c">${state.reservedResearch1YearAgo !== undefined ? toPersianDigits(state.reservedResearch1YearAgo) : ''}</td></tr>
            <tr><td>امتیاز ذخیره پژوهشی سال جاری</td><td class="c">${state.reservedResearchCurrentYear !== undefined ? toPersianDigits(state.reservedResearchCurrentYear) : ''}</td></tr>
          </tbody>
        </table>
      </div>
      <div class="p5-opinion">
        <p style="margin:0;">
          <strong>نظر کمیته ترفیع:</strong> با توجه به امتیازات کسب شده در جلسه مورخ ....................
          کمیته ترفیعات اعضای هیات علمی ${uniName} با ترفیع سالانه آقای/خانم
          <strong>${escapeHtml(config.professorName || '..................................')}</strong>
          موافقت <span class="cb"></span> مخالفت <span class="cb"></span> گردید
          و ........................ امتیاز پژوهشی برای وی قابل ذخیره می‌باشد.
        </p>
        <p style="margin:18px 0 6px;text-align:center;font-weight:700;">
          اعضای کمیته ترفیعات ${uniName}
        </p>
      </div>
    </div>
    <div class="page-num">۵</div>
  </div>

</body>
</html>`;
}
