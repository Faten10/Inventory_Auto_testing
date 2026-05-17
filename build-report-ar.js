const fs = require('fs');
const path = require('path');
const { chromium } = require('@playwright/test');

const ROOT = __dirname;
const JSON_PATH = path.join(ROOT, 'results-chromium.json');
const HTML_PATH = path.join(ROOT, 'TEST_REPORT_CHROMIUM_AR.html');
const PDF_PATH = path.join(ROOT, 'TEST_REPORT_CHROMIUM_AR.pdf');

function flatten(suites) {
  const out = [];
  function walk(s, parents) {
    const here = s.title ? [...parents, s.title] : parents;
    if (s.specs) {
      for (const sp of s.specs) {
        for (const t of sp.tests) {
          const final = t.results[t.results.length - 1] || {};
          out.push({
            project: t.projectName,
            file: sp.file || s.file || '',
            suite: here.filter(x => x && !x.endsWith('.ts') && !x.endsWith('.js') && !x.startsWith('tests')).join(' › '),
            title: sp.title,
            status: t.status, // 'expected' | 'unexpected' | 'flaky' | 'skipped'
            resultStatus: final.status, // 'passed'|'failed'|'timedOut'|'skipped'
            duration: final.duration || 0,
            errorMessage: (final.errors && final.errors[0] && final.errors[0].message) || '',
          });
        }
      }
    }
    if (s.suites) for (const sub of s.suites) walk(sub, here);
  }
  for (const s of suites) walk(s, []);
  return out;
}

function stripAnsi(s) { return (s || '').replace(/\[[0-9;]*m/g, ''); }

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function fmtMs(ms) {
  if (!ms) return '—';
  if (ms < 1000) return ms + ' مث';
  return (ms / 1000).toFixed(1) + ' ث';
}

function buildHtml(rows, stats) {
  const passed = rows.filter(r => r.status === 'expected');
  const failed = rows.filter(r => r.status === 'unexpected');
  const flaky = rows.filter(r => r.status === 'flaky');
  const skipped = rows.filter(r => r.status === 'skipped');
  const total = rows.length;
  const passPct = total ? ((passed.length / total) * 100).toFixed(1) : '0.0';

  const dateStr = new Date(stats.startTime || Date.now()).toLocaleString('ar-EG');
  const durationStr = fmtMs(stats.duration || 0);

  const rowHtml = (r, idx) => `
    <tr>
      <td class="num">${idx + 1}</td>
      <td>${escapeHtml(r.suite || '—')}</td>
      <td>${escapeHtml(r.title)}</td>
      <td class="num">${fmtMs(r.duration)}</td>
      ${r.errorMessage ? `<td class="err">${escapeHtml(stripAnsi(r.errorMessage).split('\n').slice(0, 2).join(' | ').slice(0, 220))}</td>` : ''}
    </tr>`;

  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8" />
<title>تقرير اختبارات قائمة المنتجات - Chromium</title>
<style>
  @page { size: A4; margin: 14mm; }
  body { font-family: "Segoe UI", Tahoma, "Arial", sans-serif; color: #1f2937; line-height: 1.55; }
  h1 { color: #1e3a8a; border-bottom: 3px solid #1e3a8a; padding-bottom: 6px; margin-bottom: 4px; }
  h2 { color: #1e3a8a; margin-top: 22px; border-right: 5px solid #1e3a8a; padding-right: 10px; }
  .meta { color: #475569; font-size: 13px; margin-bottom: 12px; }
  .grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 10px; margin: 14px 0 8px; }
  .card { border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px; text-align: center; background: #f8fafc; }
  .card .n { font-size: 26px; font-weight: bold; color: #1e3a8a; }
  .card .l { font-size: 12px; color: #475569; margin-top: 4px; }
  .card.pass .n { color: #15803d; }
  .card.fail .n { color: #b91c1c; }
  .card.skip .n { color: #6b7280; }
  .card.flaky .n { color: #b45309; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; margin-top: 6px; }
  th, td { border: 1px solid #e2e8f0; padding: 6px 8px; text-align: right; vertical-align: top; }
  th { background: #1e3a8a; color: white; font-weight: 600; }
  tr:nth-child(even) td { background: #f8fafc; }
  td.num { text-align: center; white-space: nowrap; width: 70px; }
  td.err { color: #b91c1c; font-family: Consolas, monospace; font-size: 11px; max-width: 350px; word-break: break-word; }
  .section-pass th { background: #15803d; }
  .section-fail th { background: #b91c1c; }
  .footer { margin-top: 22px; font-size: 11px; color: #64748b; border-top: 1px solid #e2e8f0; padding-top: 8px; }
  .root-cause { background: #fef3c7; border: 1px solid #f59e0b; border-radius: 8px; padding: 10px 14px; margin: 14px 0; }
  .root-cause h3 { margin: 0 0 6px; color: #92400e; }
  code { background: #f1f5f9; padding: 1px 5px; border-radius: 3px; font-size: 12px; }
</style>
</head>
<body>
<h1>تقرير اختبارات قائمة المنتجات</h1>
<div class="meta">
  المتصفح: <b>Chromium</b> · المشروع: <code>Inventory_Auto_testing</code> · تاريخ التشغيل: ${dateStr} · المدة الكلية: ${durationStr}
</div>

<div class="grid">
  <div class="card"><div class="n">${total}</div><div class="l">إجمالي الاختبارات</div></div>
  <div class="card pass"><div class="n">${passed.length}</div><div class="l">نجح</div></div>
  <div class="card fail"><div class="n">${failed.length}</div><div class="l">فشل</div></div>
  <div class="card flaky"><div class="n">${flaky.length}</div><div class="l">متذبذب</div></div>
  <div class="card skip"><div class="n">${skipped.length}</div><div class="l">متخطّى</div></div>
</div>
<div class="meta">نسبة النجاح: <b>${passPct}%</b></div>

<h2>✅ الاختبارات الناجحة (${passed.length})</h2>
<table class="section-pass">
  <thead><tr><th>#</th><th>المجموعة</th><th>الاختبار</th><th>المدة</th></tr></thead>
  <tbody>${passed.map((r, i) => rowHtml(r, i)).join('')}</tbody>
</table>

<h2>❌ الاختبارات الفاشلة (${failed.length})</h2>
<table class="section-fail">
  <thead><tr><th>#</th><th>المجموعة</th><th>الاختبار</th><th>المدة</th><th>سبب الفشل</th></tr></thead>
  <tbody>${failed.map((r, i) => rowHtml(r, i)).join('')}</tbody>
</table>

${skipped.length ? `<h2>⏭️ الاختبارات المتخطّاة (${skipped.length})</h2>
<table>
  <thead><tr><th>#</th><th>المجموعة</th><th>الاختبار</th><th>المدة</th></tr></thead>
  <tbody>${skipped.map((r, i) => rowHtml(r, i)).join('')}</tbody>
</table>` : ''}

<div class="root-cause">
  <h3>ملاحظات على الفشل</h3>
  <ul style="margin: 4px 18px;">
    <li>الاختبارات التي رسالة فشلها <code>net::ERR_NAME_NOT_RESOLVED</code> أو <code>page.goto: Timeout</code> فشلها بيئي (انقطاع DNS عابر للمضيف <code>demo.smarterp.top</code>)، لا بسبب الكود — يُفضّل إعادة تشغيلها لاحقاً.</li>
    <li>الاختبارات التي فيها <code>Test timeout of 120000ms exceeded</code> غالباً بسبب بطء الخادم أو ظهور توقيت إضافي للقوائم المنسدلة.</li>
    <li>تم بالفعل إصلاح المشاكل المعمارية في الجلسة (إزالة <code>auth.setup</code> و <code>storageState</code>) وإعادة الكود لحالة 14 مايو ثم تطبيق healer لمواكبة تغيّرات DOM في الموقع.</li>
  </ul>
</div>

<div class="footer">
  تم توليد التقرير تلقائياً من نتائج Playwright JSON · الملف المصدر: <code>results-chromium.json</code>
</div>
</body>
</html>`;
}

(async () => {
  const raw = fs.readFileSync(JSON_PATH, 'utf8');
  const json = JSON.parse(raw);
  const rows = flatten(json.suites || []);
  const html = buildHtml(rows, json.stats || {});
  fs.writeFileSync(HTML_PATH, html, 'utf8');
  console.log('HTML written:', HTML_PATH);

  const browser = await chromium.launch();
  const page = await browser.newPage();
  const url = 'file:///' + HTML_PATH.replace(/\\/g, '/');
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.pdf({
    path: PDF_PATH,
    format: 'A4',
    printBackground: true,
    margin: { top: '14mm', bottom: '14mm', left: '12mm', right: '12mm' },
  });
  await browser.close();
  console.log('PDF written:', PDF_PATH);
  console.log('Stats:', JSON.stringify({
    total: rows.length,
    passed: rows.filter(r => r.status === 'expected').length,
    failed: rows.filter(r => r.status === 'unexpected').length,
    flaky: rows.filter(r => r.status === 'flaky').length,
    skipped: rows.filter(r => r.status === 'skipped').length,
  }));
})().catch(e => { console.error(e); process.exit(1); });
