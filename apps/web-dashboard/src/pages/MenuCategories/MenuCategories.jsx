import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import menuManagementService from '../../services/menuManagementService';
import { apiErrorMessage } from '../../services/apiError';
import '../SystemAdmin/SystemAdmin.css';
import './MenuCategories.css';
import restaurantsService from '../../services/restaurantsService';

function sortCategories(categories) {
  return [...categories].sort(
    (first, second) =>
      Number(second.isActive) - Number(first.isActive) ||
      first.sortOrder - second.sortOrder ||
      first.id - second.id,
  );
}

function CategoriesManager({ restaurantId, restaurantIds, onRestaurantChange }) {
  const [restaurants, setRestaurants] = useState([]);
  const [categories, setCategories] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [editor, setEditor] = useState(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  const restaurantIdsKey = JSON.stringify(restaurantIds);

  useEffect(() => {
    let active = true;
    const ids = JSON.parse(restaurantIdsKey);

    async function loadRestaurants() {
      const results = await Promise.allSettled(
        ids.map((id) => restaurantsService.getRestaurantById(id)),
      );

      if (!active) return;

      setRestaurants(
        results.flatMap((result, index) =>
          result.status === 'fulfilled' && result.value
            ? [{ id: ids[index], name: result.value.name }]
            : [],
        ),
      );
    }

    loadRestaurants();

    return () => {
      active = false;
    };
  }, [restaurantIdsKey]);

  function getRestaurantName(id) {
    return restaurants.find((restaurant) => String(restaurant.id) === String(id))
      ?.name || 'Назва закладу недоступна';
  }

  const operationRef = useRef(false);
  const editorRef = useRef(null);

  const activeCategories = categories.filter((category) => category.isActive);
  const activeIds = activeCategories.map((category) => category.id);


  useEffect(() => {
    let active = true;

    async function loadCategories() {
      try {
        const result = await menuManagementService.getCategories(
          restaurantId,
          true,
        );

        if (active) {
          setCategories(sortCategories(result));
        }
      } catch (failure) {
        if (active) {
          setLoadError(
            apiErrorMessage(failure, 'Не вдалося завантажити категорії.'),
          );
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }

    loadCategories();

    return () => {
      active = false;
    };
  }, [restaurantId, attempt]);

  useEffect(() => {
    if (editor !== null) {
      editorRef.current?.focus();
    }
  }, [editor]);

  function retryLoading() {
    setLoadError('');
    setIsLoading(true);
    setAttempt((value) => value + 1);
  }

  function closeEditor() {
    setEditor(null);
    setName('');
    setDescription('');
  }

  function openEditor(category = null) {
    setError('');
    setMessage('');
    setName(category?.name || '');
    setDescription(category?.description || '');
    setEditor(category ? { id: category.id } : {});
  }

  async function runOperation(action, successMessage) {
    if (operationRef.current) return;

    operationRef.current = true;
    setBusy(true);
    setError('');
    setMessage('');

    try {
      await action();
      setMessage(successMessage);
    } catch (failure) {
      setError(
        apiErrorMessage(failure, 'Не вдалося зберегти зміни. Спробуйте ще раз.'),
      );
    } finally {
      operationRef.current = false;
      setBusy(false);
    }
  }

  function saveCategory(event) {
    event.preventDefault();

    const trimmedName = name.trim();

    if (!trimmedName) {
      setError('Введіть назву категорії. Назва не може містити лише пробіли.');
      editorRef.current?.focus();
      return;
    }

    const values = {
      name: trimmedName,
      description: description.trim() || null,
    };

    runOperation(async () => {
      const saved = editor.id
        ? await menuManagementService.updateCategory(
          restaurantId,
          editor.id,
          values,
        )
        : await menuManagementService.createCategory(restaurantId, values);

      setCategories((current) =>
        sortCategories([
          ...current.filter((category) => category.id !== saved.id),
          saved,
        ]),
      );

      closeEditor();
    }, editor.id ? 'Категорію оновлено.' : 'Категорію створено.');
  }

  function moveCategory(categoryId, direction) {
    const index = activeIds.indexOf(categoryId);
    const target = index + direction;

    if (index < 0 || target < 0 || target >= activeIds.length) return;

    const reorderedIds = [...activeIds];

    [reorderedIds[index], reorderedIds[target]] = [
      reorderedIds[target],
      reorderedIds[index],
    ];

    runOperation(async () => {
      const reordered = await menuManagementService.reorderCategories(
        restaurantId,
        reorderedIds,
      );

      setCategories((current) =>
        sortCategories([
          ...reordered,
          ...current.filter((category) => !category.isActive),
        ]),
      );
    }, 'Порядок категорій збережено.');
  }

  function deleteCategory(category) {
    const confirmed = window.confirm(
      `Видалити категорію «${category.name}»?\n\nВидалити можна лише категорію без страв. Цю дію неможливо скасувати.`,
    );

    if (!confirmed) return;

    runOperation(async () => {
      await menuManagementService.deleteCategory(restaurantId, category.id);

      setCategories((current) =>
        current.filter((item) => item.id !== category.id),
      );

      if (editor?.id === category.id) {
        closeEditor();
      }
    }, 'Категорію видалено.');
  }

  return (
    <>
      <div className="admin-toolbar categories-page__toolbar">
        {restaurantIds.length > 1 ? (
          <label className="admin-form__field">
            Заклад
            <select
              value={restaurantId}
              disabled={busy}
              onChange={(event) => onRestaurantChange(event.target.value)}
            >
              {restaurantIds.map((id) => (
                <option key={id} value={id}>
                  {getRestaurantName(id)}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <div className="admin-form__field">
            <span>Заклад</span>
            <strong className="categories-page__restaurant-name">
              {getRestaurantName(restaurantId)}
            </strong>
          </div>
        )}

        <Link
          className="admin-button"
          to={`/restaurants/${restaurantId}`}
        >
          Відкрити меню ↗
        </Link>
      </div>

      {error && (
        <div className="admin-message admin-message--error" role="alert">
          {error}
        </div>
      )}

      {message && (
        <div className="admin-message admin-message--success" role="status">
          {message}
        </div>
      )}

      {isLoading ? (
        <p className="admin-message" role="status">
          Завантажуємо категорії…
        </p>
      ) : loadError ? (
        <div className="admin-message admin-message--error" role="alert">
          <p>{loadError}</p>
          <button
            className="admin-button"
            type="button"
            onClick={retryLoading}
          >
            Спробувати ще раз
          </button>
        </div>
      ) : (
        <section className="admin-section" aria-busy={busy}>
          <div className="admin-section__heading">
            <div>
              <h2>Категорії меню</h2>
              <p>
                Змінюйте назви, описи та послідовність категорій у меню.
              </p>
            </div>

            <button
              className="admin-button admin-button--primary"
              type="button"
              disabled={busy}
              onClick={() => openEditor()}
            >
              + Додати категорію
            </button>
          </div>

          {editor !== null && (
            <div className="admin-section__editor">
              <form className="admin-editor admin-form" onSubmit={saveCategory}>
                <div className="admin-editor__heading">
                  <h2>
                    {editor.id ? 'Редагування категорії' : 'Нова категорія'}
                  </h2>
                </div>

                <fieldset disabled={busy}>
                  <div className="admin-form__grid">
                    <label className="admin-form__field">
                      Назва *
                      <input
                        ref={editorRef}
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                        maxLength={150}
                        required
                        placeholder="Наприклад, гарячі страви"
                      />
                    </label>

                    <label className="admin-form__field admin-form__field--wide">
                      Опис
                      <textarea
                        value={description}
                        onChange={(event) => setDescription(event.target.value)}
                        maxLength={2000}
                        rows={3}
                        placeholder="Необов’язковий опис категорії"
                      />
                    </label>
                  </div>

                  <div className="admin-form__actions">
                    <button
                      className="admin-button admin-button--primary"
                      type="submit"
                    >
                      {busy ? 'Зберігаємо…' : 'Зберегти'}
                    </button>

                    <button
                      className="admin-button"
                      type="button"
                      onClick={closeEditor}
                    >
                      Скасувати
                    </button>
                  </div>
                </fieldset>
              </form>
            </div>
          )}

          <p className="admin-section__count">
            Усього: {categories.length} · Активних: {activeCategories.length}
          </p>

          {categories.length === 0 ? (
            <div className="admin-message">
              Категорій поки немає. Створіть першу категорію для меню закладу.
            </div>
          ) : (
            <div className="admin-table-wrapper">
              <table className="admin-table categories-page__table">
                <caption className="admin-table__caption">
                  Стрілки змінюють порядок активних категорій. Зміни
                  зберігаються одразу.
                </caption>

                <thead>
                  <tr>
                    <th scope="col">Порядок</th>
                    <th scope="col">Категорія</th>
                    <th scope="col">Статус</th>
                    <th scope="col">Дії</th>
                  </tr>
                </thead>

                <tbody>
                  {categories.map((category) => {
                    const index = activeIds.indexOf(category.id);

                    return (
                      <tr key={category.id}>
                        <td>
                          <div className="categories-page__order">
                            <span>{category.isActive ? index + 1 : '—'}</span>

                            {category.isActive && (
                              <>
                                <button
                                  className="admin-button"
                                  type="button"
                                  disabled={busy || index === 0}
                                  onClick={() => moveCategory(category.id, -1)}
                                  aria-label={`Підняти категорію «${category.name}»`}
                                >
                                  ↑
                                </button>

                                <button
                                  className="admin-button"
                                  type="button"
                                  disabled={
                                    busy || index === activeIds.length - 1
                                  }
                                  onClick={() => moveCategory(category.id, 1)}
                                  aria-label={`Опустити категорію «${category.name}»`}
                                >
                                  ↓
                                </button>
                              </>
                            )}
                          </div>
                        </td>

                        <th scope="row">
                          <span className="admin-table__name">
                            {category.name}
                          </span>
                          {category.description && (
                            <span className="admin-table__secondary">
                              {category.description}
                            </span>
                          )}
                        </th>

                        <td>
                          <span
                            className={`admin-status ${category.isActive
                                ? 'admin-status--active'
                                : 'admin-status--inactive'
                              }`}
                          >
                            {category.isActive ? 'Активна' : 'Неактивна'}
                          </span>
                        </td>

                        <td>
                          <div className="admin-table__actions">
                            <button
                              className="admin-button"
                              type="button"
                              disabled={busy || !category.isActive}
                              onClick={() => openEditor(category)}
                            >
                              Редагувати
                            </button>

                            <button
                              className="admin-button admin-button--danger"
                              type="button"
                              disabled={busy}
                              onClick={() => deleteCategory(category)}
                            >
                              Видалити
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </>
  );
}

function MenuCategories({ session }) {
  const restaurantIds = session?.user?.restaurantIds || [];
  const [selectedId, setSelectedId] = useState('');

  const restaurantId = restaurantIds.find(
    (id) => String(id) === String(selectedId),
  ) ?? restaurantIds[0];

  return (
    <main className="admin-page categories-page">
      <header className="admin-page__header">
        <div>
          <p className="admin-page__eyebrow">Керування закладом</p>
          <h1>Категорії меню</h1>
          <p className="admin-page__intro">
            Упорядковуйте меню свого закладу.
          </p>
        </div>
      </header>

      {restaurantId == null ? (
        <p className="admin-message">
          За вами не закріплено жодного закладу.
        </p>
      ) : (
        <CategoriesManager
          key={restaurantId}
          restaurantId={restaurantId}
          restaurantIds={restaurantIds}
          onRestaurantChange={setSelectedId}
        />
      )}
    </main>
  );
}

export default MenuCategories;