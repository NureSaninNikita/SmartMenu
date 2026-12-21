# QA-13: Шаблон повторного звіту SLA (після оптимізації DB та BE)

> Цей шаблон використовується після розблокування та завершення задач оптимізації БД і бекенду.
> Автоматична генерація виконується командами нижче — заповніть лише поля версії релізу/коміту оптимізації.

## Команди для повторного запуску

```bash
cd apps/web-dashboard
node scripts/load-tests/load-test-100vu.mjs --out qa-reports/QA-13-post-opt-raw.json

node scripts/load-tests/verify-sla.mjs \
  --input qa-reports/QA-13-post-opt-raw.json \
  --baseline qa-reports/QA-12-load-baseline-raw.json \
  --report qa-reports/QA-13-sla-report.md \
  --strict
```

## Метадані прогону (заповнити після оптимізації)

- **Дата прогону:** `YYYY-MM-DD HH:MM UTC`
- **Коміт / реліз оптимізації DB+BE:** `<git-sha / release-tag>`
- **Стенд (URL з `.env.local`):** `<VITE_SMARTMENU_API_URL>`
- **Параметри:** `LOAD_VUS=100`, `LOAD_DURATION_SEC=20`, `LOAD_STOPLIST_PROBES=10`, `LOAD_THINK_TIME_MS=150`

## Критерії приймання (SLA)

| Категорія | Ціль SLA | Baseline p95 (QA-12) | Post-Opt p95 (QA-13) | Post-Opt % у SLA | Вердикт |
|---|---|---:|---:|---:|---|
| Звичайні API | ≥ 95% ≤ 2000 мс | *(з `QA-12`)* | *(заповниться скриптом)* | *(заповниться скриптом)* | PASS / FAIL |
| Рекомендації | ≥ 95% ≤ 3000 мс | *(з `QA-12`)* | *(заповниться скриптом)* | *(заповниться скриптом)* | PASS / FAIL |
| Затримка стоп-листа | ≥ 95% ≤ 5000 мс | *(з `QA-12`)* | *(заповниться скриптом)* | *(заповниться скриптом)* | PASS / FAIL |
