/**
 * SmartMenu 100-VU Load Test Script (QA-12 & QA-13)
 * Reads configuration exclusively from environment variables or ../.env.local (zero hardcoded secrets).
 *
 * Usage:
 *   node scripts/load-tests/load-test-100vu.mjs
 *   LOAD_VUS=100 LOAD_DURATION_SEC=25 node scripts/load-tests/load-test-100vu.mjs --out qa-reports/QA-12-load-baseline-raw.json
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import axios from 'axios';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_ROOT = path.resolve(__dirname, '../..');

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return {};
  const out = {};
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    const val = line.slice(eq + 1).trim();
    if (key && !(key in process.env)) out[key] = val;
  }
  return out;
}

const fileEnv = loadEnvFile(path.join(WEB_ROOT, '.env.local'));
const env = (key, fallback = '') => process.env[key] ?? fileEnv[key] ?? fallback;

const API_URL = env('SMARTMENU_API_URL') || env('VITE_SMARTMENU_API_URL');
const ADMIN_EMAIL = env('VITE_TEST_ADMIN_EMAIL');
const ADMIN_PASSWORD = env('VITE_TEST_ADMIN_PASSWORD');
const VUS = Number(env('LOAD_VUS', '100'));
const DURATION_SEC = Number(env('LOAD_DURATION_SEC', '20'));
const STOPLIST_PROBES = Number(env('LOAD_STOPLIST_PROBES', '10'));
const THINK_TIME_MS = Number(env('LOAD_THINK_TIME_MS', '150'));

const outArgIndex = process.argv.indexOf('--out');
const OUT_FILE =
  outArgIndex !== -1 && process.argv[outArgIndex + 1]
    ? path.resolve(WEB_ROOT, process.argv[outArgIndex + 1])
    : path.join(WEB_ROOT, 'qa-reports', 'QA-12-load-baseline-raw.json');

if (!API_URL || !ADMIN_EMAIL || !ADMIN_PASSWORD) {
  console.error('Missing required env vars in .env.local: VITE_SMARTMENU_API_URL, VITE_TEST_ADMIN_EMAIL, VITE_TEST_ADMIN_PASSWORD');
  process.exit(2);
}

const httpClient = axios.create({
  baseURL: API_URL,
  validateStatus: () => true,
  httpAgent: new http.Agent({ keepAlive: true, maxSockets: Math.max(120, VUS + 20) }),
  httpsAgent: new https.Agent({ keepAlive: true, maxSockets: Math.max(120, VUS + 20) }),
});

async function apiFetch(urlPath, { method = 'GET', token = '', body = null, timeoutMs = 25_000 } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;

  const start = performance.now();
  try {
    const res = await httpClient.request({
      url: urlPath,
      method,
      headers,
      data: body !== null ? body : undefined,
      timeout: timeoutMs,
    });
    const durationMs = performance.now() - start;
    return {
      ok: res.status >= 200 && res.status < 300,
      status: res.status,
      durationMs,
      data: res.data,
    };
  } catch (error) {
    const durationMs = performance.now() - start;
    return {
      ok: false,
      status: error.code === 'ECONNABORTED' ? 408 : 0,
      durationMs,
      data: null,
      error: error.message,
    };
  }
}

function percentile(sorted, p) {
  if (sorted.length === 0) return null;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Number(sorted[idx].toFixed(2));
}

function summarize(samples, slaMs) {
  const durations = samples.map((s) => s.durationMs).sort((a, b) => a - b);
  const okSamples = samples.filter((s) => s.ok);
  const withinSla = okSamples.filter((s) => s.durationMs <= slaMs);
  const statusCounts = {};
  for (const s of samples) {
    statusCounts[s.status] = (statusCounts[s.status] || 0) + 1;
  }
  const avg = durations.length
    ? Number((durations.reduce((sum, v) => sum + v, 0) / durations.length).toFixed(2))
    : null;
  return {
    count: samples.length,
    okCount: okSamples.length,
    errorCount: samples.length - okSamples.length,
    errorRatePct: samples.length ? Number((((samples.length - okSamples.length) / samples.length) * 100).toFixed(2)) : 0,
    slaMs,
    withinSlaCount: withinSla.length,
    withinSlaPct: samples.length ? Number(((withinSla.length / samples.length) * 100).toFixed(2)) : 0,
    minMs: durations.length ? Number(durations[0].toFixed(2)) : null,
    avgMs: avg,
    p50Ms: percentile(durations, 50),
    p90Ms: percentile(durations, 90),
    p95Ms: percentile(durations, 95),
    p99Ms: percentile(durations, 99),
    maxMs: durations.length ? Number(durations[durations.length - 1].toFixed(2)) : null,
    statusCounts,
  };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  console.log(`[LoadTest] Target: ${API_URL} | VUs: ${VUS} | Duration: ${DURATION_SEC}s | StopList probes: ${STOPLIST_PROBES}`);

  const sysLogin = await apiFetch('/auth/login', {
    method: 'POST',
    body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
  });
  if (!sysLogin.ok || !sysLogin.data?.token) {
    throw new Error(`SystemAdmin login failed: HTTP ${sysLogin.status}`);
  }
  const sysToken = sysLogin.data.token;

  const suffix = crypto.randomBytes(5).toString('hex');
  const testUserEmail = `load.vu.${Date.now()}.${suffix}@smartmenu-qa.example.com`;
  const testUserPass = `LoadPass!${suffix}`;
  const regUser = await apiFetch('/auth/register', {
    method: 'POST',
    body: { firstName: 'Load', lastName: 'Tester', email: testUserEmail, password: testUserPass },
  });
  if (!regUser.ok) throw new Error(`Register load user failed: HTTP ${regUser.status}`);
  const testUserId = regUser.data.id;

  const userLogin = await apiFetch('/auth/login', {
    method: 'POST',
    body: { email: testUserEmail, password: testUserPass },
  });
  if (!userLogin.ok) throw new Error(`Login load user failed: HTTP ${userLogin.status}`);
  const userToken = userLogin.data.token;

  const restRes = await apiFetch('/admin/restaurants', {
    method: 'POST',
    token: sysToken,
    body: {
      name: `QA Load Rest ${suffix}`,
      description: 'Тимчасовий заклад для навантажувального тестування',
      address: `Тестова ${suffix}`,
      city: 'Харків',
      latitude: 49.9935,
      longitude: 36.2304,
      openingHoursJson: JSON.stringify({ daily: '09:00-22:00' }),
      status: 'Active',
      moderationReason: 'QA load test setup',
    },
  });
  if (!restRes.ok) throw new Error(`Create load restaurant failed: HTTP ${restRes.status}`);
  const restId = restRes.data.id;
  const restCity = restRes.data.city || 'Харків';

  const restAdminEmail = `load.admin.${Date.now()}.${suffix}@smartmenu-qa.example.com`;
  const restAdminPass = `LoadAdm!${suffix}`;
  const regAdmin = await apiFetch('/auth/register', {
    method: 'POST',
    body: { firstName: 'Load', lastName: 'Admin', email: restAdminEmail, password: restAdminPass },
  });
  if (!regAdmin.ok) throw new Error(`Register load admin failed: HTTP ${regAdmin.status}`);
  const restAdminId = regAdmin.data.id;

  await apiFetch(`/admin/users/${restAdminId}/restaurants/${restId}`, { method: 'POST', token: sysToken });
  const restAdminLogin = await apiFetch('/auth/login', {
    method: 'POST',
    body: { email: restAdminEmail, password: restAdminPass },
  });
  const restAdminToken = restAdminLogin.data.token;

  const catRes = await apiFetch(`/admin/restaurants/${restId}/categories`, {
    method: 'POST',
    token: restAdminToken,
    body: { name: 'Load Основні' },
  });
  const catId = catRes.data.id;

  const dishRes = await apiFetch(`/admin/restaurants/${restId}/dishes`, {
    method: 'POST',
    token: restAdminToken,
    body: { categoryId: catId, name: 'Load Тестова страва', price: 190, ingredientIds: [] },
  });
  const dishId = dishRes.data.id;

  const existingRestsRes = await apiFetch('/restaurants');
  const existingRest = (existingRestsRes.data || []).find((r) => r.id !== restId) || restRes.data;
  const targetRestId = existingRest.id;
  const targetCity = existingRest.city || restCity;

  const ordinarySamples = [];
  const recommendationSamples = [];
  const stopListSamples = [];
  const endpointBreakdown = {};

  function record(bucket, name, result) {
    bucket.push(result);
    if (!endpointBreakdown[name]) endpointBreakdown[name] = [];
    endpointBreakdown[name].push(result);
  }

  const ordinaryTasks = [
    { name: 'GET /restaurants', fn: () => apiFetch('/restaurants') },
    { name: 'GET /restaurants/search', fn: () => apiFetch(`/restaurants/search?city=${encodeURIComponent(targetCity)}&page=1&pageSize=20`) },
    { name: 'GET /restaurants/{id}/menu', fn: () => apiFetch(`/restaurants/${targetRestId}/menu`) },
    { name: 'GET /restaurants/{id}/dishes', fn: () => apiFetch(`/restaurants/${targetRestId}/dishes?page=1&pageSize=20`) },
    { name: 'GET /dishes/{id}', fn: () => apiFetch(`/dishes/${dishId}`) },
    { name: 'GET /reviews/public', fn: () => apiFetch(`/reviews/public?dishId=${dishId}&page=1&pageSize=10`) },
    { name: 'GET /auth/me', fn: () => apiFetch('/auth/me', { token: userToken }) },
  ];

  const recommendationTasks = [
    { name: 'GET /restaurants/{id}/recommendations', fn: () => apiFetch(`/restaurants/${targetRestId}/recommendations`, { token: userToken }) },
    { name: 'GET /restaurants/recommendations', fn: () => apiFetch(`/restaurants/recommendations?city=${encodeURIComponent(targetCity)}&page=1&pageSize=10`, { token: userToken }) },
  ];

  const startedAt = new Date().toISOString();
  const testStartMs = performance.now();
  const deadlineMs = testStartMs + DURATION_SEC * 1000;

  try {

    const vuWorkers = Array.from({ length: VUS }, (_, vuIndex) => (async () => {

      await sleep((vuIndex / VUS) * 1500);
      let step = vuIndex;
      while (performance.now() < deadlineMs) {
        const isRec = step % 3 === 0;
        if (isRec) {
          const task = recommendationTasks[step % recommendationTasks.length];
          const res = await task.fn();
          record(recommendationSamples, task.name, res);
        } else {
          const task = ordinaryTasks[step % ordinaryTasks.length];
          const res = await task.fn();
          record(ordinarySamples, task.name, res);
        }
        step += 1;
        if (THINK_TIME_MS > 0 && performance.now() < deadlineMs) {
          await sleep(THINK_TIME_MS + (step % 5) * 20);
        }
      }
    })());

    const stopListWorker = (async () => {
      await sleep(1800);
      const intervalMs = Math.max(800, Math.floor(((DURATION_SEC - 3) * 1000) / Math.max(1, STOPLIST_PROBES)));
      let targetAvailable = false;

      for (let i = 0; i < STOPLIST_PROBES; i += 1) {
        const expectedStatus = targetAvailable ? 'Available' : 'Unavailable';
        const probeStart = performance.now();
        const patchRes = await apiFetch(
          `/admin/restaurants/${restId}/dishes/${dishId}/availability`,
          { method: 'PATCH', token: restAdminToken, body: { isAvailable: targetAvailable } }
        );

        let propagated = false;
        let finalStatus = patchRes.status;
        if (patchRes.ok) {
          for (let attempt = 0; attempt < 5; attempt += 1) {
            const menuRes = await apiFetch(`/restaurants/${restId}/menu`);
            finalStatus = menuRes.status;
            const found = menuRes.data?.categories
              ?.flatMap((c) => c.dishes || [])
              .find((d) => d.id === dishId);
            if (menuRes.ok && found?.status === expectedStatus) {
              propagated = true;
              break;
            }
            await sleep(100);
          }
        }

        const totalPropagationMs = performance.now() - probeStart;
        stopListSamples.push({
          ok: patchRes.ok && propagated,
          status: propagated ? 200 : finalStatus,
          durationMs: totalPropagationMs,
          patchMs: Number(patchRes.durationMs.toFixed(2)),
          expectedStatus,
        });

        targetAvailable = !targetAvailable;
        if (i < STOPLIST_PROBES - 1 && performance.now() < deadlineMs) {
          await sleep(intervalMs);
        }
      }
    })();

    await Promise.all([...vuWorkers, stopListWorker]);
  } finally {
    await apiFetch(`/admin/users/${testUserId}/active`, { method: 'PATCH', token: sysToken, body: { isActive: false } });
    await apiFetch(`/admin/users/${restAdminId}/active`, { method: 'PATCH', token: sysToken, body: { isActive: false } });
    await apiFetch(`/admin/restaurants/${restId}/moderation`, {
      method: 'POST',
      token: sysToken,
      body: { action: 'Deactivate', reason: 'QA load test cleanup' },
    });
  }

  const totalElapsedSec = Number(((performance.now() - testStartMs) / 1000).toFixed(2));
  const totalRequests = ordinarySamples.length + recommendationSamples.length + stopListSamples.length;

  const ordinarySummary = summarize(ordinarySamples, 2000);
  const recommendationSummary = summarize(recommendationSamples, 3000);
  const stopListSummary = summarize(stopListSamples, 5000);

  const perEndpoint = {};
  for (const [name, list] of Object.entries(endpointBreakdown)) {
    const sla = name.includes('recommendations') ? 3000 : 2000;
    perEndpoint[name] = summarize(list, sla);
  }

  const report = {
    meta: {
      startedAt,
      finishedAt: new Date().toISOString(),
      elapsedSec: totalElapsedSec,
      targetApiUrl: API_URL,
      vus: VUS,
      configuredDurationSec: DURATION_SEC,
      thinkTimeMs: THINK_TIME_MS,
      stopListProbes: STOPLIST_PROBES,
      totalRequests,
      throughputRps: Number((totalRequests / Math.max(0.1, totalElapsedSec)).toFixed(2)),
      environment: {
        os: `${os.platform()} ${os.release()} (${os.arch()})`,
        nodeVersion: process.version,
        cpuModel: os.cpus()[0]?.model || 'unknown',
        cpuCores: os.cpus().length,
        totalMemoryGb: Number((os.totalmem() / 1024 ** 3).toFixed(2)),
      },
    },
    categories: {
      ordinaryApi: ordinarySummary,
      recommendations: recommendationSummary,
      stopListPropagation: stopListSummary,
    },
    slaVerdict: {
      ordinaryApiPass: ordinarySummary.withinSlaPct >= 95 && ordinarySummary.p95Ms !== null && ordinarySummary.p95Ms <= 2000,
      recommendationsPass: recommendationSummary.withinSlaPct >= 95 && recommendationSummary.p95Ms !== null && recommendationSummary.p95Ms <= 3000,
      stopListPass: stopListSummary.withinSlaPct >= 95 && stopListSummary.p95Ms !== null && stopListSummary.p95Ms <= 5000,
    },
    perEndpoint,
  };
  report.slaVerdict.allPassed =
    report.slaVerdict.ordinaryApiPass &&
    report.slaVerdict.recommendationsPass &&
    report.slaVerdict.stopListPass;

  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
  fs.writeFileSync(OUT_FILE, JSON.stringify(report, null, 2), 'utf8');

  console.log('\n=== LOAD TEST SUMMARY (100 VUs) ===');
  console.log(`Elapsed: ${totalElapsedSec}s | Total Requests: ${totalRequests} | Throughput: ${report.meta.throughputRps} req/s`);
  console.log(`Ordinary APIs (SLA <= 2000ms):     count=${ordinarySummary.count}, p95=${ordinarySummary.p95Ms}ms, withinSLA=${ordinarySummary.withinSlaPct}%, err=${ordinarySummary.errorRatePct}% -> ${report.slaVerdict.ordinaryApiPass ? 'PASS' : 'FAIL'}`);
  console.log(`Recommendations (SLA <= 3000ms):   count=${recommendationSummary.count}, p95=${recommendationSummary.p95Ms}ms, withinSLA=${recommendationSummary.withinSlaPct}%, err=${recommendationSummary.errorRatePct}% -> ${report.slaVerdict.recommendationsPass ? 'PASS' : 'FAIL'}`);
  console.log(`Stop-list prop (SLA <= 5000ms):    count=${stopListSummary.count}, p95=${stopListSummary.p95Ms}ms, withinSLA=${stopListSummary.withinSlaPct}%, err=${stopListSummary.errorRatePct}% -> ${report.slaVerdict.stopListPass ? 'PASS' : 'FAIL'}`);
  console.log(`Saved raw JSON to: ${OUT_FILE}`);
}

main().catch((err) => {
  console.error('[LoadTest] Fatal error:', err);
  process.exit(1);
});
