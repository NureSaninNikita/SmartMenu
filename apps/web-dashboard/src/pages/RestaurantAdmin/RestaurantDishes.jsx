import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import dishManagementService from '../../services/dishManagementService';
import restaurantsService from '../../services/restaurantsService';
import { apiErrorMessage } from '../../services/apiError';
import DishPhotos from './DishPhotos';
import '../SystemAdmin/SystemAdmin.css';
import './RestaurantDishes.css';
import ConfirmDialog from '../../components/ConfirmDialog/ConfirmDialog';

const emptyForm = {
  categoryId: '',
  name: '',
  description: '',
  price: '',
  weightGrams: '',
  calories: '',
  proteins: '',
  fats: '',
  carbohydrates: '',
  ingredientIds: [],
};

const numericFields = [
  ['weightGrams', 'Вага, г'],
  ['calories', 'Калорійність, ккал'],
  ['proteins', 'Білки, г'],
  ['fats', 'Жири, г'],
  ['carbohydrates', 'Вуглеводи, г'],
];

const statusLabels = {
  Active: 'Активна',
  Inactive: 'Неактивна',
  Archived: 'Архівна',
  Available: 'Доступна',
  Unavailable: 'Недоступна',
};

const priceFormatter = new Intl.NumberFormat('uk-UA', {
  style: 'currency',
  currency: 'UAH',
});

function DishesManager({ restaurantId, restaurantIds, onRestaurantChange }) {
  const [categories, setCategories] = useState([]);
  const [ingredients, setIngredients] = useState([]);
  const [dishes, setDishes] = useState([]);
  const [restaurants, setRestaurants] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [ingredientName, setIngredientName] = useState('');
  const [ingredientQuery, setIngredientQuery] = useState('');
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('current');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [archiveTarget, setArchiveTarget] = useState(null);
  const [archiveError, setArchiveError] = useState('');

  const operationRef = useRef(false);
  const nameRef = useRef(null);
  const editorRef = useRef(null);
  const restaurantIdsKey = JSON.stringify(restaurantIds);

  useEffect(() => {
    let active = true;

    Promise.all([
      dishManagementService.getCategories(restaurantId),
      dishManagementService.getIngredients(),
      dishManagementService.getDishes(restaurantId),
    ])
      .then(([nextCategories, nextIngredients, nextDishes]) => {
        if (!active) return;

        setCategories(nextCategories);
        setIngredients(nextIngredients);
        setDishes(nextDishes);
      })
      .catch((failure) => {
        if (active) {
          setLoadError(
            apiErrorMessage(failure, 'Не вдалося завантажити меню.'),
          );
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [restaurantId, attempt]);

  useEffect(() => {
    let active = true;
    const ids = JSON.parse(restaurantIdsKey);

    Promise.allSettled(
      ids.map((id) => restaurantsService.getRestaurantById(id)),
    ).then((results) => {
      if (!active) return;

      setRestaurants(
        results.flatMap((result, index) =>
          result.status === 'fulfilled' && result.value
            ? [{ id: ids[index], name: result.value.name }]
            : [],
        ),
      );
    });

    return () => {
      active = false;
    };
  }, [restaurantIdsKey]);

  useEffect(() => {
    if (editorOpen) {
      editorRef.current?.scrollIntoView({ block: 'start' });
      nameRef.current?.focus({ preventScroll: true });
    }
  }, [editorOpen, editingId]);

  const selectedDish = dishes.find((dish) => dish.id === editingId);

  const filteredDishes = dishes.filter((dish) => {
    const matchesName = dish.name
      .toLocaleLowerCase('uk-UA')
      .includes(query.trim().toLocaleLowerCase('uk-UA'));

    const matchesCategory =
      !categoryFilter || String(dish.categoryId) === categoryFilter;

    const matchesStatus =
      statusFilter === 'all' ||
      (statusFilter === 'archived'
        ? dish.status === 'Archived'
        : dish.status !== 'Archived');

    return matchesName && matchesCategory && matchesStatus;
  });

  const filteredIngredients = ingredients.filter((ingredient) =>
    ingredient.name
      .toLocaleLowerCase('uk-UA')
      .includes(ingredientQuery.trim().toLocaleLowerCase('uk-UA')),
  );

  function getRestaurantName(id) {
    return (
      restaurants.find((restaurant) => String(restaurant.id) === String(id))
        ?.name || 'Назва закладу недоступна'
    );
  }

  function getCategoryName(id) {
    return (
      categories.find((category) => String(category.id) === String(id))
        ?.name || 'Категорія недоступна'
    );
  }

  function setField(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function toggleIngredient(id) {
    setForm((current) => ({
      ...current,
      ingredientIds: current.ingredientIds.includes(id)
        ? current.ingredientIds.filter((item) => item !== id)
        : [...current.ingredientIds, id],
    }));
  }

  function closeEditor() {
    setEditorOpen(false);
    setEditingId(null);
    setForm(emptyForm);
    setIngredientName('');
    setIngredientQuery('');
  }

  function openEditor(dish = null) {
    if (operationRef.current || dish?.status === 'Archived') return;

    setError('');
    setMessage('');
    setIngredientName('');
    setIngredientQuery('');
    setEditingId(dish?.id ?? null);

    setForm(
      dish
        ? {
          categoryId: String(dish.categoryId),
          name: dish.name,
          description: dish.description || '',
          price: String(dish.price),
          weightGrams: dish.weightGrams ?? '',
          calories: dish.calories ?? '',
          proteins: dish.proteins ?? '',
          fats: dish.fats ?? '',
          carbohydrates: dish.carbohydrates ?? '',
          ingredientIds: (dish.ingredients || []).map(
            (ingredient) => ingredient.id,
          ),
        }
        : { ...emptyForm },
    );

    setEditorOpen(true);
  }

  async function run(action, success) {
    if (operationRef.current) return false;

    operationRef.current = true;
    setBusy(true);
    setError('');
    setMessage('');

    try {
      await action();
    } catch (failure) {
      setError(apiErrorMessage(failure, 'Не вдалося виконати дію.'));
      operationRef.current = false;
      setBusy(false);
      return false;
    }

    try {
      const [nextIngredients, nextDishes] = await Promise.all([
        dishManagementService.getIngredients(),
        dishManagementService.getDishes(restaurantId),
      ]);

      setIngredients(nextIngredients);
      setDishes(nextDishes);
      setMessage(success);
    } catch {
      setMessage(success);
      setError(
        'Зміни збережено, але не вдалося оновити список. Оновіть сторінку, щоб отримати актуальні дані.',
      );
    } finally {
      operationRef.current = false;
      setBusy(false);
    }

    return true;
  }

  function requestArchive(dish) {
    if (operationRef.current || dish.status === 'Archived') return;

    setArchiveError('');
    setArchiveTarget(dish);
  }

  async function archiveDish() {
    if (!archiveTarget || operationRef.current) return;

    const dish = archiveTarget;

    operationRef.current = true;
    setBusy(true);
    setArchiveError('');
    setError('');
    setMessage('');

    try {
      const result = await dishManagementService.archiveDish(
        restaurantId,
        dish.id,
      );

      setDishes((current) =>
        current.map((item) =>
          item.id === dish.id
            ? {
              ...item,
              status: result.status,
              updatedAt: result.updatedAt,
            }
            : item,
        ),
      );

      if (editingId === dish.id) {
        closeEditor();
      }

      setArchiveTarget(null);
      setMessage('Страву архівовано. Оцінки та відгуки збережено.');
    } catch (failure) {
      setArchiveError(
        apiErrorMessage(failure, 'Не вдалося архівувати страву. Спробуйте ще раз.'),
      );
    } finally {
      operationRef.current = false;
      setBusy(false);
    }
  }

  function saveDish(event) {
    event.preventDefault();

    if (!form.name.trim()) {
      setError('Введіть назву страви.');
      nameRef.current?.focus();
      return;
    }

    if (selectedDish?.status === 'Archived') {
      setError('Архівну страву не можна редагувати.');
      return;
    }

    if (
      !categories.some(
        (category) => String(category.id) === String(form.categoryId),
      )
    ) {
      setError('Оберіть доступну категорію.');
      return;
    }

    const price = Number(form.price);

    if (
      String(form.price).trim() === '' ||
      !Number.isFinite(price) ||
      price < 0 ||
      price > 99999999.99
    ) {
      setError('Введіть коректну невід’ємну ціну.');
      return;
    }

    const values = {
      categoryId: Number(form.categoryId),
      name: form.name.trim(),
      description: form.description.trim() || null,
      price,
      ingredientIds: form.ingredientIds,
    };

    for (const [field, label] of numericFields) {
      const value = form[field] === '' ? null : Number(form[field]);

      if (
        value !== null &&
        (!Number.isFinite(value) || value < 0 || value > 999999.99)
      ) {
        setError(`Перевірте поле «${label}».`);
        return;
      }

      values[field] = value;
    }

    run(async () => {
      const saved = editingId
        ? await dishManagementService.updateDish(
          restaurantId,
          editingId,
          values,
        )
        : await dishManagementService.createDish(restaurantId, values);

      setDishes((current) => [
        ...current.filter((dish) => dish.id !== saved.id),
        saved,
      ]);

      setEditingId(saved.id);
    }, 'Страву збережено. Фотографії можна додати нижче.');
  }

  function addIngredient(event) {
    event.preventDefault();

    const name = ingredientName.trim();

    if (!name) {
      setError('Введіть назву інгредієнта.');
      return;
    }

    const existing = ingredients.find(
      (ingredient) =>
        ingredient.name.toLocaleLowerCase('uk-UA') ===
        name.toLocaleLowerCase('uk-UA'),
    );

    if (existing) {
      setForm((current) => ({
        ...current,
        ingredientIds: [...new Set([...current.ingredientIds, existing.id])],
      }));
      setIngredientName('');
      setMessage('Інгредієнт уже існує та доданий до складу форми.');
      return;
    }

    run(async () => {
      const created = await dishManagementService.createIngredient(name);

      setIngredients((current) => [...current, created]);
      setForm((current) => ({
        ...current,
        ingredientIds: [...new Set([...current.ingredientIds, created.id])],
      }));
      setIngredientName('');
    }, 'Інгредієнт створено та вибрано. Збережіть страву, щоб оновити склад.');
  }

  return (
    <>
      <div className="admin-toolbar restaurant-dishes__restaurant">
        {restaurantIds.length > 1 ? (
          <label className="admin-form__field">
            Заклад
            <select
              value={restaurantId}
              disabled={busy}
              onChange={(event) => {
                if (
                  editorOpen &&
                  !window.confirm(
                    'Перейти до іншого закладу? Незбережені зміни форми буде втрачено.',
                  )
                ) {
                  return;
                }

                onRestaurantChange(event.target.value);
              }}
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
            <strong className="restaurant-dishes__restaurant-name">
              {getRestaurantName(restaurantId)}
            </strong>
          </div>
        )}

        <Link className="admin-button" to={`/restaurants/${restaurantId}`}>
          Відкрити меню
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
          Завантажуємо меню…
        </p>
      ) : loadError ? (
        <div className="admin-message admin-message--error" role="alert">
          <p>{loadError}</p>
          <button
            className="admin-button"
            type="button"
            onClick={() => {
              setLoadError('');
              setIsLoading(true);
              setAttempt((current) => current + 1);
            }}
          >
            Спробувати ще раз
          </button>
        </div>
      ) : (
        <>
          <div className="admin-section__heading">
            <div>
              <h2>Страви меню</h2>
              <p>Редагуйте склад, ціну, характеристики та фотографії.</p>
            </div>

            <button
              className="admin-button admin-button--primary"
              type="button"
              disabled={busy || categories.length === 0}
              onClick={() => openEditor()}
            >
              + Додати страву
            </button>
          </div>

          {categories.length === 0 && (
            <div className="admin-message">
              <p>Для додавання страви спочатку створіть категорію.</p>
              <Link
                className="admin-button"
                to="/restaurant-admin/categories"
              >
                Керувати категоріями
              </Link>
            </div>
          )}

          {editorOpen && (
            <div
              ref={editorRef}
              className="admin-section__editor restaurant-dishes__editor"
            >
              <form className="admin-editor admin-form" onSubmit={saveDish}>
                <div className="admin-editor__heading">
                  <h2>{editingId ? 'Редагування страви' : 'Нова страва'}</h2>
                </div>

                <fieldset disabled={busy || selectedDish?.status === 'Archived'}>
                  <div className="admin-form__grid">
                    <label className="admin-form__field">
                      Назва *
                      <input
                        ref={nameRef}
                        required
                        maxLength={200}
                        value={form.name}
                        onChange={(event) => setField('name', event.target.value)}
                      />
                    </label>

                    <label className="admin-form__field">
                      Категорія *
                      <select
                        required
                        value={form.categoryId}
                        onChange={(event) =>
                          setField('categoryId', event.target.value)
                        }
                      >
                        <option value="">Оберіть категорію</option>
                        {categories.map((category) => (
                          <option key={category.id} value={category.id}>
                            {category.name}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="admin-form__field admin-form__field--wide">
                      Опис
                      <textarea
                        rows={3}
                        maxLength={5000}
                        value={form.description}
                        onChange={(event) =>
                          setField('description', event.target.value)
                        }
                      />
                    </label>
                  </div>

                  <div className="restaurant-dishes__numbers">
                    <label className="admin-form__field">
                      Ціна, грн *
                      <input
                        type="number"
                        required
                        min="0"
                        max="99999999.99"
                        step="0.01"
                        value={form.price}
                        onChange={(event) =>
                          setField('price', event.target.value)
                        }
                      />
                    </label>

                    {numericFields.map(([field, label]) => (
                      <label className="admin-form__field" key={field}>
                        {label}
                        <input
                          type="number"
                          min="0"
                          max="999999.99"
                          step="0.01"
                          value={form[field]}
                          onChange={(event) =>
                            setField(field, event.target.value)
                          }
                        />
                      </label>
                    ))}
                  </div>

                  <div className="restaurant-dishes__ingredients">
                    <label className="admin-form__field">
                      Інгредієнти · Вибрано: {form.ingredientIds.length}
                      <input
                        type="search"
                        placeholder="Знайти інгредієнт"
                        value={ingredientQuery}
                        onChange={(event) =>
                          setIngredientQuery(event.target.value)
                        }
                      />
                    </label>

                    <div className="restaurant-dishes__ingredient-list">
                      {filteredIngredients.map((ingredient) => (
                        <label
                          className="restaurant-dishes__ingredient"
                          key={ingredient.id}
                        >
                          <input
                            type="checkbox"
                            checked={form.ingredientIds.includes(ingredient.id)}
                            onChange={() => toggleIngredient(ingredient.id)}
                          />
                          <span>{ingredient.name}</span>
                        </label>
                      ))}

                      {filteredIngredients.length === 0 && (
                        <p className="restaurant-dishes__empty">
                          Інгредієнтів не знайдено.
                        </p>
                      )}
                    </div>
                  </div>

                  <p className="admin-form__hint">
                    Порожні необов’язкові характеристики не зберігатимуться
                    як нульові значення.
                  </p>

                  <div className="admin-form__actions">
                    <button
                      className="admin-button admin-button--primary"
                      type="submit"
                      disabled={categories.length === 0}
                    >
                      {busy ? 'Зачекайте…' : 'Зберегти страву'}
                    </button>

                    <button
                      className="admin-button"
                      type="button"
                      onClick={closeEditor}
                    >
                      Закрити форму
                    </button>
                  </div>
                </fieldset>
              </form>

              <form
                className="admin-editor admin-form restaurant-dishes__ingredient-form"
                onSubmit={addIngredient}
              >
                <fieldset disabled={busy || selectedDish?.status === 'Archived'}>
                  <label className="admin-form__field">
                    Немає потрібного інгредієнта? Додайте новий
                    <input
                      required
                      maxLength={120}
                      value={ingredientName}
                      onChange={(event) =>
                        setIngredientName(event.target.value)
                      }
                      placeholder="Назва інгредієнта"
                    />
                  </label>

                  <div className="admin-form__actions">
                    <button className="admin-button" type="submit">
                      Додати інгредієнт
                    </button>
                  </div>
                </fieldset>
              </form>

              {selectedDish?.status === 'Archived' ? (
                <p className="admin-message">
                  Страву архівовано. Редагування та зміна фотографій недоступні.
                </p>
              ) : selectedDish ? (
                <DishPhotos
                  key={`${restaurantId}-${selectedDish.id}`}
                  restaurantId={restaurantId}
                  dish={selectedDish}
                  busy={busy}
                  run={run}
                />
              ) : (
                <p className="admin-message">
                  Спочатку збережіть нову страву, після цього можна додати фото.
                </p>
              )}
            </div>
          )}

          <div className="admin-toolbar restaurant-dishes__filters">
            <label className="admin-form__field">
              Пошук за назвою
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Введіть назву страви"
              />
            </label>

            <label className="admin-form__field">
              Категорія
              <select
                value={categoryFilter}
                onChange={(event) => setCategoryFilter(event.target.value)}
              >
                <option value="">Усі категорії</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="admin-form__field">
              Статус
              <select
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value)}
              >
                <option value="current">Поточні страви</option>
                <option value="archived">Архівні страви</option>
                <option value="all">Усі страви</option>
              </select>
            </label>
          </div>

          <p className="admin-section__count">
            Показано: {filteredDishes.length} із {dishes.length}
          </p>

          {filteredDishes.length === 0 ? (
            <div className="admin-message">
              {dishes.length === 0
                ? 'Страв поки немає. Додайте першу страву до меню.'
                : 'За обраними умовами страв не знайдено.'}
            </div>
          ) : (
            <div className="admin-table-wrapper">
              <table className="admin-table restaurant-dishes__table">
                <thead>
                  <tr>
                    <th scope="col">Страва</th>
                    <th scope="col">Категорія</th>
                    <th scope="col">Ціна</th>
                    <th scope="col">Статус</th>
                    <th scope="col">Дії</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredDishes.map((dish) => (
                    <tr key={dish.id}>
                      <th scope="row">
                        <span className="admin-table__name">{dish.name}</span>
                        {dish.description && (
                          <span className="admin-table__secondary">
                            {dish.description}
                          </span>
                        )}
                      </th>

                      <td>{getCategoryName(dish.categoryId)}</td>

                      <td className="restaurant-dishes__price">
                        {priceFormatter.format(dish.price)}
                      </td>

                      <td>
                        <span
                          className={`admin-status ${dish.status === 'Active' ||
                            dish.status === 'Available'
                            ? 'admin-status--active'
                            : 'admin-status--inactive'
                            }`}
                        >
                          {statusLabels[dish.status] || dish.status}
                        </span>
                      </td>

                      <td>
                        <div className="admin-table__actions">
                          <button
                            className="admin-button"
                            type="button"
                            disabled={busy || dish.status === 'Archived'}
                            onClick={() => openEditor(dish)}
                          >
                            Редагувати
                          </button>

                          {dish.status !== 'Archived' && (
                            <>
                              <Link
                                className="admin-button"
                                to={`/restaurants/${restaurantId}/dishes/${dish.id}`}
                              >
                                Відкрити
                              </Link>

                              <button
                                className="admin-button admin-button--danger"
                                type="button"
                                disabled={busy}
                                onClick={() => requestArchive(dish)}
                              >
                                Архівувати
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {archiveTarget && (
        <ConfirmDialog
          title={`Архівувати страву «${archiveTarget.name}»?`}
          confirmLabel="Архівувати"
          pendingLabel="Архівуємо…"
          danger
          busy={busy}
          error={archiveError}
          onConfirm={archiveDish}
          onCancel={() => {
            if (operationRef.current) return;

            setArchiveTarget(null);
            setArchiveError('');
          }}
        >
          <p>
            Страва зникне з меню. Оцінки та відгуки збережуться.
            Редагування та відновлення страви наразі недоступні.
          </p>

          {editorOpen && editingId === archiveTarget.id && (
            <p>Незбережені зміни відкритої форми буде втрачено.</p>
          )}
        </ConfirmDialog>
      )}
    </>
  );
}

function RestaurantDishes({ session }) {
  const restaurantIds = session?.user?.restaurantIds || [];
  const [selectedId, setSelectedId] = useState('');

  const restaurantId =
    restaurantIds.find((id) => String(id) === String(selectedId)) ??
    restaurantIds[0];

  return (
    <main className="admin-page restaurant-dishes">
      {restaurantId == null ? (
        <p className="admin-message">
          За вами не закріплено жодного закладу.
        </p>
      ) : (
        <DishesManager
          key={restaurantId}
          restaurantId={restaurantId}
          restaurantIds={restaurantIds}
          onRestaurantChange={setSelectedId}

        />
      )}
    </main>
  );
}

export default RestaurantDishes;