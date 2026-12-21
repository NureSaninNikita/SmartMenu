/**
 * SmartMenu SLA Verification & Markdown Report Generator (QA-13)
 * Evaluates raw load-test JSON against required SLA thresholds:
 *   - >= 95% ordinary API requests <= 2000 ms (p95 <= 2s)
 *   - >= 95% recommendation requests <= 3000 ms (p95 <= 3s)
 *   - Stop-list propagation <= 5000 ms (p95 <= 5s, >= 95%)
 *
 * Usage:
 *   node scripts/load-tests/verify-sla.mjs --input qa-reports/QA-12-load-baseline-raw.json --report qa-reports/QA-13-sla-report.md
 *   node scripts/load-tests/verify-sla.mjs --input qa-reports/QA-13-post-opt-raw.json --baseline qa-reports/QA-12-load-baseline-raw.json --report qa-reports/QA-13-sla-report.md
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_ROOT = path.resolve(__dirname, '../..');

function arg(flag, fallback = '') {
  const i = process.argv.indexOf(flag);
  return i !== -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

const inputPath = path.resolve(WEB_ROOT, arg('--input', 'qa-reports/QA-12-load-baseline-raw.json'));
const baselinePath = arg('--baseline') ? path.resolve(WEB_ROOT, arg('--baseline')) : '';
const reportPath = path.resolve(WEB_ROOT, arg('--report', 'qa-reports/QA-13-sla-report.md'));
const strictExit = process.argv.includes('--strict');

if (!fs.existsSync(inputPath)) {
  console.error(`Input file not found: ${inputPath}`);
  process.exit(2);
}

const current = JSON.parse(fs.readFileSync(inputPath, 'utf8'));
const baseline = baselinePath && fs.existsSync(baselinePath)
  ? JSON.parse(fs.readFileSync(baselinePath, 'utf8'))
  : null;

const { ordinaryApi, recommendations, stopListPropagation } = current.categories;
const { ordinaryApiPass, recommendationsPass, stopListPass, allPassed } = current.slaVerdict;

const badge = (ok) => (ok ? 'PASS' : 'FAIL');

const endpointRows = Object.entries(current.perEndpoint || {})
  .map(
    ([name, m]) =>
      `| \`${name}\` | ${m.count} | ${m.p50Ms ?? '—'} | ${m.p95Ms ?? '—'} | ${m.maxMs ?? '—'} | ${m.withinSlaPct}% | ${m.errorRatePct}% |`
  )
  .join('\n');

let comparisonSection = '';
if (baseline) {
  const bOrd = baseline.categories.ordinaryApi;
  const bRec = baseline.categories.recommendations;
  const bStop = baseline.categories.stopListPropagation;
  comparisonSection = `
## Порівняння «До оптимізації» vs «Після оптимізації»

| Категорія | Baseline p95 (мс) | Поточний p95 (мс) | Зміна p95 | Baseline у SLA | Поточний у SLA |
|---|---:|---:|---:|---:|---:|
| Звичайні API (≤ 2000 мс) | ${bOrd.p95Ms} | ${ordinaryApi.p95Ms} | ${(ordinaryApi.p95Ms - bOrd.p95Ms).toFixed(1)} мс | ${bOrd.withinSlaPct}% | ${ordinaryApi.withinSlaPct}% |
| Рекомендації (≤ 3000 мс) | ${bRec.p95Ms} | ${recommendations.p95Ms} | ${(recommendations.p95Ms - bRec.p95Ms).toFixed(1)} мс | ${bRec.withinSlaPct}% | ${recommendations.withinSlaPct}% |
| Стоп-лист (≤ 5000 мс) | ${bStop.p95Ms} | ${stopListPropagation.p95Ms} | ${(stopListPropagation.p95Ms - bStop.p95Ms).toFixed(1)} мс | ${bStop.withinSlaPct}% | ${stopListPropagation.withinSlaPct}% |
`;
}

const markdown = `# QA-13: Звіт перевірки SLA під навантаженням (100 активних користувачів)

- **Загальний вердикт SLA:** **${allPassed ? 'PASS (усі критерії виконано)' : 'FAIL (є невідповідності SLA)'}**
- **Дата та час запуску (UTC):** \`${current.meta.startedAt}\` — \`${current.meta.finishedAt}\`
- **Тривалість:** ${current.meta.elapsedSec} с
- **Загальна кількість запитів:** ${current.meta.totalRequests} (**${current.meta.throughputRps} req/s**)

## Середовище та параметри тесту

| Параметр | Значення |
|---|---|
| Цільовий API | \`${current.meta.targetApiUrl}\` |
| Активні віртуальні користувачі (VU) | ${current.meta.vus} |
| Задана тривалість | ${current.meta.configuredDurationSec} с |
| Think-time між запитами | ${current.meta.thinkTimeMs} мс |
| Кількість проб стоп-листа під навантаженням | ${current.meta.stopListProbes} |
| ОС клієнта тестування | ${current.meta.environment.os} |
| Node.js | ${current.meta.environment.nodeVersion} |
| CPU / RAM | ${current.meta.environment.cpuModel} (${current.meta.environment.cpuCores} ядер) / ${current.meta.environment.totalMemoryGb} ГБ |

## Відповідність цільовим критеріям SLA

| Категорія | Ціль SLA | Запитів | p50 (мс) | p95 (мс) | p99 (мс) | Max (мс) | У межах SLA | Помилки | Вердикт |
|---|---|---:|---:|---:|---:|---:|---:|---:|---|
| Звичайні API | ≥ 95% ≤ 2000 мс | ${ordinaryApi.count} | ${ordinaryApi.p50Ms} | **${ordinaryApi.p95Ms}** | ${ordinaryApi.p99Ms} | ${ordinaryApi.maxMs} | **${ordinaryApi.withinSlaPct}%** | ${ordinaryApi.errorRatePct}% | **${badge(ordinaryApiPass)}** |
| Рекомендації | ≥ 95% ≤ 3000 мс | ${recommendations.count} | ${recommendations.p50Ms} | **${recommendations.p95Ms}** | ${recommendations.p99Ms} | ${recommendations.maxMs} | **${recommendations.withinSlaPct}%** | ${recommendations.errorRatePct}% | **${badge(recommendationsPass)}** |
| Затримка стоп-листа | ≥ 95% ≤ 5000 мс | ${stopListPropagation.count} | ${stopListPropagation.p50Ms} | **${stopListPropagation.p95Ms}** | ${stopListPropagation.p99Ms} | ${stopListPropagation.maxMs} | **${stopListPropagation.withinSlaPct}%** | ${stopListPropagation.errorRatePct}% | **${badge(stopListPass)}** |
${comparisonSection}
## Деталізація по ендпоінтах

| Ендпоінт | Запитів | p50 (мс) | p95 (мс) | Max (мс) | У межах SLA | Помилки |
|---|---:|---:|---:|---:|---:|---:|
${endpointRows}

## Як повторити замір після оптимізації DB та BE

\`\`\`bash
cd apps/web-dashboard
node scripts/load-tests/load-test-100vu.mjs --out qa-reports/QA-13-post-opt-raw.json
node scripts/load-tests/verify-sla.mjs \\
  --input qa-reports/QA-13-post-opt-raw.json \\
  --baseline qa-reports/QA-12-load-baseline-raw.json \\
  --report qa-reports/QA-13-sla-report.md \\
  --strict
\`\`\`
`;

fs.mkdirSync(path.dirname(reportPath), { recursive: true });
fs.writeFileSync(reportPath, markdown, 'utf8');
console.log(`[VerifySLA] Report written to ${reportPath} | Overall verdict: ${allPassed ? 'PASS' : 'FAIL'}`);

if (strictExit && !allPassed) {
  process.exit(1);
}
