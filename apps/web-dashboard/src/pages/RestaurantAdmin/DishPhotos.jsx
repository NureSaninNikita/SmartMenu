import { useEffect, useRef, useState } from 'react';
import dishManagementService from '../../services/dishManagementService';
import { imageUrl } from '../../services/dishesService';
import './DishPhotos.css';

function PhotoPreview({ file }) {
  const imageRef = useRef(null);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    const image = imageRef.current;

    if (image) {
      image.src = url;
    }

    return () => {
      URL.revokeObjectURL(url);
    };
  }, [file]);

  return (
    <img
      ref={imageRef}
      alt="Попередній перегляд обраного фото"
    />
  );
}

function DishPhotos({ restaurantId, dish, busy, run }) {
  const [selections, setSelections] = useState({});
  const [error, setError] = useState('');
  const inputRef = useRef(null);
  const positionRef = useRef(1);

  const photos = dish.photos || [];

  const occupiedPositions = [1, 2, 3].filter(
    (position) =>
      selections[position] ||
      photos.some((photo) => Number(photo.position) === position),
  );

  const availablePosition = [1, 2, 3].find(
    (position) => !occupiedPositions.includes(position),
  );

  function openFilePicker(position) {
    if (busy) return;

    positionRef.current = position;
    inputRef.current.value = '';
    inputRef.current.click();
  }

  function chooseFile(event) {
    const file = event.target.files?.[0];

    if (!file) return;

    setError('');

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Оберіть зображення JPEG, PNG або WebP.');
      return;
    }

    if (file.size === 0 || file.size > 5 * 1024 * 1024) {
      setError('Фото має бути непорожнім і не перевищувати 5 МБ.');
      return;
    }

    const position = positionRef.current;

    setSelections((current) => ({
      ...current,
      [position]: file,
    }));
  }

  function cancelSelection(position) {
    setSelections((current) => {
      const next = { ...current };
      delete next[position];
      return next;
    });

    setError('');
  }

  async function uploadPhoto(position) {
    const file = selections[position];

    if (!file || busy) return;

    const existingPhoto = photos.find(
      (photo) => Number(photo.position) === position,
    );

    if (
      existingPhoto &&
      !window.confirm('Замінити збережене фото обраним зображенням?')
    ) {
      return;
    }

    const succeeded = await run(
      () =>
        dishManagementService.uploadPhoto(
          restaurantId,
          dish.id,
          position,
          file,
        ),
      'Фото збережено.',
    );

    if (succeeded) {
      cancelSelection(position);
    }
  }

  function deletePhoto(photo) {
    if (busy || !window.confirm('Видалити це фото?')) return;

    run(
      () =>
        dishManagementService.deletePhoto(
          restaurantId,
          dish.id,
          photo.position,
        ),
      'Фото видалено.',
    );
  }

  return (
    <section className="admin-editor dish-photos">
      <div className="admin-section__heading">
        <div>
          <h2>Фотографії</h2>
          <p>
            До трьох фото. JPEG, PNG або WebP, до 5 МБ кожне.
            Натисніть на фото, щоб обрати заміну.
          </p>
        </div>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={chooseFile}
        disabled={busy}
        hidden
      />

      {error && (
        <p className="admin-message admin-message--error" role="alert">
          {error}
        </p>
      )}

      <div className="dish-photos__list">
        {occupiedPositions.map((position) => {
          const photo = photos.find(
            (item) => Number(item.position) === position,
          );

          const pendingFile = selections[position];

          return (
            <div className="dish-photos__slot" key={position}>
              <button
                className="dish-photos__picker"
                type="button"
                disabled={busy}
                onClick={() => openFilePicker(position)}
                aria-label="Обрати інше зображення для цього фото"
              >
                {pendingFile ? (
                  <PhotoPreview file={pendingFile} />
                ) : (
                  <img
                    src={imageUrl(photo.imageUrl)}
                    alt={`Фото страви «${dish.name}»`}
                  />
                )}

                <span className="dish-photos__overlay" aria-hidden="true">
                  Обрати інше фото
                </span>
              </button>

              <div className="dish-photos__caption">
                {pendingFile ? (
                  <>
                    <span className="dish-photos__pending">
                      Не збережено
                    </span>

                    <div className="dish-photos__actions">
                      <button
                        className="admin-button admin-button--primary"
                        type="button"
                        disabled={busy}
                        onClick={() => uploadPhoto(position)}
                      >
                        Зберегти
                      </button>

                      <button
                        className="admin-button"
                        type="button"
                        disabled={busy}
                        onClick={() => cancelSelection(position)}
                      >
                        Скасувати
                      </button>
                    </div>
                  </>
                ) : (
                  <button
                    className="admin-button admin-button--danger"
                    type="button"
                    disabled={busy}
                    onClick={() => deletePhoto(photo)}
                  >
                    Видалити
                  </button>
                )}
              </div>
            </div>
          );
        })}

        {availablePosition !== undefined && (
          <div className="dish-photos__slot dish-photos__slot--add">
            <button
              className="dish-photos__picker dish-photos__picker--add"
              type="button"
              disabled={busy}
              onClick={() => openFilePicker(availablePosition)}
              aria-label="Додати фото страви"
            >
              <span className="dish-photos__placeholder">
                <span aria-hidden="true">+</span>
                Додати фото
              </span>
            </button>
          </div>
        )}
      </div>

      {busy && (
        <p className="dish-photos__status" role="status">
          Виконуємо запит…
        </p>
      )}
    </section>
  );
}

export default DishPhotos;