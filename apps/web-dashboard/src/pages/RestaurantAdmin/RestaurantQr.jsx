import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  generateQrPngDataUrl,
  generateQrSvg,
} from '../../utils/qrCodeGenerator';
import qrMenuService, {
  buildQrMenuPath,
  buildQrMenuUrl,
} from '../../services/qrMenuService';
import { apiErrorMessage } from '../../services/apiError';
import '../SystemAdmin/SystemAdmin.css';
import './RestaurantQr.css';

function DownloadIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 4v11m0 0l-4-4m4 4l4-4M4 19h16"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CopyIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="9" y="9" width="11" height="11" rx="2" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M5 15H4a1 1 0 01-1-1V4a1 1 0 011-1h10a1 1 0 011 1v1"
        stroke="currentColor"
        strokeWidth="1.8"
      />
    </svg>
  );
}

function InfoIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth="1.8" />
      <path d="M12 10.5v6M12 7.5h.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function triggerDownload(href, filename) {
  const link = document.createElement('a');
  link.href = href;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

function QrPanel({ restaurantId, restaurantIds, onRestaurantChange }) {
  const [restaurants, setRestaurants] = useState([]);
  const [publicStatus, setPublicStatus] = useState('loading');
  const [statusError, setStatusError] = useState('');
  const [tableNumber, setTableNumber] = useState('');
  const [copied, setCopied] = useState(false);

  const restaurantIdsKey = JSON.stringify(restaurantIds);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const ids = JSON.parse(restaurantIdsKey);

    Promise.allSettled(
      ids.map((id) => qrMenuService.getPublicRestaurantStatus(id, { signal: controller.signal }))
    ).then((results) => {
      if (!active) return;
      setRestaurants(
        results.map((result, index) => {
          const id = ids[index];
          if (result.status === 'fulfilled') {
            return {
              id,
              status: result.value.status,
              name: result.value.restaurant?.name || `Заклад №${id}`,
              city: result.value.restaurant?.city || '',
            };
          }
          return { id, status: 'Error', name: `Заклад №${id}`, city: '' };
        })
      );
    });

    return () => {
      active = false;
      controller.abort();
    };
  }, [restaurantIdsKey]);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setPublicStatus('loading');
    setStatusError('');

    qrMenuService
      .getPublicRestaurantStatus(restaurantId, { signal: controller.signal })
      .then((result) => {
        if (!active) return;
        setPublicStatus(result.status);
      })
      .catch((failure) => {
        if (!active || failure?.code === 'ERR_CANCELED') return;
        setPublicStatus('Error');
        setStatusError(apiErrorMessage(failure, 'Не вдалося перевірити статус закладу.'));
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [restaurantId]);

  const qrUrl = buildQrMenuUrl(restaurantId, tableNumber);
  const qrPath = buildQrMenuPath(restaurantId, tableNumber);

  const { qrSvgMarkup, qrPreviewSrc, qrError } = useMemo(() => {
    try {
      const svg = generateQrSvg(qrUrl, {
        margin: 4,
        darkColor: '#12464b',
        lightColor: '#ffffff',
      });
      const previewSrc = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
      return { qrSvgMarkup: svg, qrPreviewSrc: previewSrc, qrError: '' };
    } catch {
      return {
        qrSvgMarkup: '',
        qrPreviewSrc: '',
        qrError: 'Не вдалося згенерувати QR-код. Перевірте параметри посилання.',
      };
    }
  }, [qrUrl]);

  const currentRestaurant = restaurants.find(
    (item) => String(item.id) === String(restaurantId)
  );
  const displayName = currentRestaurant?.name || `Заклад №${restaurantId}`;
  const cleanTable = tableNumber.trim();
  const fileSuffix = cleanTable
    ? `restaurant-${restaurantId}-table-${cleanTable.replace(/[^a-zA-Z0-9_-]/g, '')}`
    : `restaurant-${restaurantId}`;

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(qrUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      setCopied(false);
    }
  }

  function handleDownloadPng() {
    const pngUrl = generateQrPngDataUrl(qrUrl, {
      sizePx: 1024,
      margin: 4,
      darkColor: '#12464b',
      lightColor: '#ffffff',
    });
    if (!pngUrl) return;
    triggerDownload(pngUrl, `smartmenu-qr-${fileSuffix}.png`);
  }

  function handleDownloadSvg() {
    if (!qrSvgMarkup) return;
    const blob = new Blob([qrSvgMarkup], { type: 'image/svg+xml;charset=utf-8' });
    const objectUrl = URL.createObjectURL(blob);
    triggerDownload(objectUrl, `smartmenu-qr-${fileSuffix}.svg`);
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  }

  return (
    <>
      <header className="admin-section__heading">
        <div>
          <h1>QR-код меню</h1>
          <p>
            Завантажте QR-код для столиків або входу в заклад — гості відкриють актуальне
            меню без входу в акаунт.
          </p>
        </div>

        <Link className="admin-button admin-button--primary" to={qrPath}>
          Відкрити гостьове меню ↗
        </Link>
      </header>

      {restaurantIds.length > 1 && (
        <div className="admin-toolbar restaurant-qr__selector">
          <label className="admin-form__field">
            Заклад
            <select
              value={restaurantId}
              onChange={(event) => onRestaurantChange(event.target.value)}
            >
              {restaurantIds.map((id) => {
                const found = restaurants.find((item) => String(item.id) === String(id));
                return (
                  <option key={id} value={id}>
                    {found?.name || `Заклад №${id}`}
                  </option>
                );
              })}
            </select>
          </label>
        </div>
      )}

      {publicStatus === 'Unavailable' && (
        <div className="admin-message admin-message--error" role="alert">
          Заклад наразі не опублікований (очікує перевірки або деактивований). Поки статус не
          «Активний», гості за цим QR-кодом бачитимуть повідомлення «Заклад тимчасово
          недоступний».
        </div>
      )}

      {statusError && (
        <div className="admin-message admin-message--error" role="alert">
          {statusError}
        </div>
      )}

      {qrError && (
        <div className="admin-message admin-message--error" role="alert">
          {qrError}
        </div>
      )}

      <div className="restaurant-qr__grid">
        <section className="restaurant-qr__preview-card" aria-label="Попередній перегляд QR-коду">
          <div className="restaurant-qr__card-head">
            <span className="restaurant-qr__eyebrow">SmartMenu · QR-меню</span>
            <h2>{displayName}</h2>
            {cleanTable && <span className="restaurant-qr__table-pill">Стіл №{cleanTable}</span>}
          </div>

          <div className="restaurant-qr__code-box">
            {qrPreviewSrc ? (
              <img
                src={qrPreviewSrc}
                alt={`QR-код меню для ${displayName}${cleanTable ? `, стіл №${cleanTable}` : ''}`}
                width="240"
                height="240"
              />
            ) : (
              <div className="restaurant-qr__loading" role="status">
                Генеруємо QR-код…
              </div>
            )}
          </div>

          <p className="restaurant-qr__scan-hint">
            Наведіть камеру смартфона, щоб відкрити меню закладу
          </p>
        </section>

        <section className="restaurant-qr__controls-card" aria-label="Параметри та завантаження QR-коду">
          <h2>Посилання та завантаження</h2>

          <div className="restaurant-qr__field">
            <label htmlFor="qr-direct-link">Пряме посилання на гостьове меню</label>
            <div className="restaurant-qr__link-row">
              <input
                id="qr-direct-link"
                type="text"
                readOnly
                value={qrUrl}
                onFocus={(event) => event.target.select()}
              />
              <button
                type="button"
                className="admin-button"
                onClick={handleCopy}
              >
                <CopyIcon />
                <span>{copied ? 'Скопійовано' : 'Копіювати'}</span>
              </button>
            </div>
          </div>

          <div className="restaurant-qr__field">
            <label htmlFor="qr-table-input">
              Номер столу (необов’язково — для табличок на столиках)
            </label>
            <input
              id="qr-table-input"
              type="text"
              maxLength={20}
              placeholder="Наприклад, 4"
              value={tableNumber}
              onChange={(event) => setTableNumber(event.target.value)}
            />
            <small>
              Залиште порожнім, щоб отримати єдиний базовий QR-код для всього закладу.
            </small>
          </div>

          <div className="restaurant-qr__downloads">
            <button
              type="button"
              className="admin-button admin-button--primary"
              disabled={!qrSvgMarkup}
              onClick={handleDownloadPng}
            >
              <DownloadIcon />
              <span>Завантажити PNG (для друку)</span>
            </button>

            <button
              type="button"
              className="admin-button"
              disabled={!qrSvgMarkup}
              onClick={handleDownloadSvg}
            >
              <DownloadIcon />
              <span>Завантажити SVG (вектор)</span>
            </button>
          </div>

          <div className="restaurant-qr__callout">
            <InfoIcon />
            <div>
              <strong>QR-код залишається сталим після змін у меню.</strong>{' '}
              Посилання прив’язане до постійного ідентифікатора закладу (<code>#{restaurantId}</code>).
              Ви можете додавати страви, змінювати ціни, категорії чи стоп-лист — друкувати новий
              QR-код не потрібно.
            </div>
          </div>
        </section>
      </div>
    </>
  );
}

function RestaurantQr({ session }) {
  const restaurantIds = session?.user?.restaurantIds || [];
  const [selectedId, setSelectedId] = useState('');

  const restaurantId =
    restaurantIds.find((id) => String(id) === String(selectedId)) ??
    restaurantIds[0];

  return (
    <main className="admin-page restaurant-qr">
      {restaurantId == null ? (
        <p className="admin-message">За вами не закріплено жодного закладу.</p>
      ) : (
        <QrPanel
          key={restaurantId}
          restaurantId={restaurantId}
          restaurantIds={restaurantIds}
          onRestaurantChange={setSelectedId}
        />
      )}
    </main>
  );
}

export default RestaurantQr;
