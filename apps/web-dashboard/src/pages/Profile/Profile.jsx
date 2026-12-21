import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import reviewService from '../../services/reviewService';
import MyReviews from './MyReviews';
import ProfileEditor from './ProfileEditor';
import UserAvatar from '../../components/UserAvatar/UserAvatar';
import { imageUrl } from '../../services/dishesService';

import {
  PREFS_CHANGE_EVENT,
  addBlacklistIngredient,
  readPreferences,
  removeBlacklistIngredient,
  toggleBlacklistDish,
  toggleBlacklistRestaurant,
  toggleWhitelistDish,
  toggleWhitelistRestaurant,
} from '../../services/preferencesStore';
import { apiErrorMessage } from '../../services/apiError';
import '../../components/Feedback/Feedback.css';
import './Profile.css';

const PROFILE_TABS = [
  { id: 'profile', label: 'Особисті дані' },
  { id: 'taste', label: 'Смаковий профіль' },
  { id: 'reviews', label: 'Мої відгуки' },
];

const TASTE_STORAGE_KEY = 'smartmenu_taste_profile_v1';
const TASTE_LEVEL_LABELS = {
  1: 'Мінімальна',
  2: 'Помірна',
  3: 'Середня',
  4: 'Висока',
  5: 'Максимальна',
};
const TASTE_DIMENSIONS = [
  { key: 'spiciness', label: 'Гострота' },
  { key: 'sweetness', label: 'Солодкість' },
  { key: 'saltiness', label: 'Солоність' },
  { key: 'herbs', label: 'Пряність' },
];
const CUISINE_OPTIONS = [
  'Українська',
  'Італійська',
  'Грузинська',
  'Азійська',
  'Вегетаріанські страви',
  'Десерти',
];
const DEFAULT_TASTE = {
  spiciness: 2,
  sweetness: 3,
  saltiness: 2,
  herbs: 4,
  cuisines: ['Українська', 'Десерти'],
};

function readTasteProfile() {
  try {
    const raw = localStorage.getItem(TASTE_STORAGE_KEY);
    if (!raw) return DEFAULT_TASTE;
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_TASTE,
      ...parsed,
      cuisines: Array.isArray(parsed.cuisines) ? parsed.cuisines : DEFAULT_TASTE.cuisines,
    };
  } catch {
    return DEFAULT_TASTE;
  }
}

function Profile({ session, onLogout }) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const user = session.user;

  const tabParam = searchParams.get('tab');
  const activeTab = PROFILE_TABS.some((t) => t.id === tabParam) ? tabParam : 'profile';

  const [prefs, setPrefs] = useState(readPreferences);
  const [taste, setTaste] = useState(readTasteProfile);
  const [tasteSaved, setTasteSaved] = useState(false);
  const [newIngredient, setNewIngredient] = useState('');

  useEffect(() => {
    const sync = () => setPrefs(readPreferences());
    window.addEventListener(PREFS_CHANGE_EVENT, sync);
    return () => window.removeEventListener(PREFS_CHANGE_EVENT, sync);
  }, []);

  function setTab(tab) {
    setSearchParams(
      tab === 'profile' ? new URLSearchParams() : new URLSearchParams({ tab }),
      { replace: true }
    );
  }

  function handleSaveTaste() {
    try {
      localStorage.setItem(TASTE_STORAGE_KEY, JSON.stringify(taste));
    } catch {
    
    }
    setTasteSaved(true);
  }

  function handleResetTaste() {
    setTaste(DEFAULT_TASTE);
    setTasteSaved(false);
  }

  function toggleCuisine(cuisine) {
    setTasteSaved(false);
    setTaste((prev) => ({
      ...prev,
      cuisines: prev.cuisines.includes(cuisine)
        ? prev.cuisines.filter((c) => c !== cuisine)
        : [...prev.cuisines, cuisine],
    }));
  }

  function handleAddBlacklistIngredient(event) {
    event.preventDefault();
    if (!newIngredient.trim()) return;
    setPrefs(addBlacklistIngredient(newIngredient));
    setNewIngredient('');
  }

  function handleLogout() {
    if (onLogout) onLogout();
    navigate('/', { replace: true });
  }

  const initial = [user.firstName, user.lastName]
    .map((n) => (n || '').trim().charAt(0).toLocaleUpperCase('uk-UA'))
    .join('') || (user.email || 'U').charAt(0).toLocaleUpperCase('uk-UA');

  return (
    <main className="profile-page">
      <section className="profile-card">
        <header className="profile-card__header">
          <div className="profile-card__title-group">
            <h1>Мій профіль</h1>
            <p className="profile-card__subtitle">
              Керуйте особистими даними, смаковими вподобаннями та відгуками.
            </p>
          </div>

          <div className="profile-card__user-chip">
            <UserAvatar
              className="profile-sidebar__avatar"
              initial={initial}
              src={imageUrl(user.avatarUrl)}
            />
            <div className="profile-card__user-meta">
              <h2 className="profile-card__greeting">
                Вітаємо, {user.firstName || 'користувачу'}
              </h2>
              <button
                type="button"
                className="profile-card__logout-inline"
                onClick={handleLogout}
              >
                Вийти
              </button>
            </div>
          </div>
        </header>

        <nav className="profile-tabs" aria-label="Розділи профілю">
          <div className="profile-tabs__list" role="tablist">
            {PROFILE_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                className={
                  activeTab === tab.id
                    ? 'profile-tab profile-tab--active'
                    : 'profile-tab'
                }
                onClick={() => setTab(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="profile-tabs__extra">
            {user.role === 'RestaurantAdmin' && (
              <Link to="/restaurant-admin" className="profile-tabs__role-link">
                Керування закладом →
              </Link>
            )}
            {user.role === 'SystemAdmin' && (
              <Link to="/admin" className="profile-tabs__role-link">
                Панель адміністратора →
              </Link>
            )}
          </div>
        </nav>

        <div className="profile-card__body">
          {activeTab === 'profile' && (
            <>
              <ProfileEditor key={user.id} session={session} />

              {user.restaurantIds?.length > 0 && (
                <div className="profile-restaurants-box">
                  <span className="profile-restaurants-box__label">Закріплені заклади</span>
                  <div className="profile-restaurants-links">
                    {user.restaurantIds.map((id) => (
                      <Link key={id} to={`/restaurants/${id}`}>
                        Заклад №{id} ↗
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {activeTab === 'taste' && (
            <div className="taste-profile">
              <div className="taste-card taste-card--intro">
                <div className="taste-card__head">
                  <div className="taste-card__title-row">
                    <span className="taste-card__icon" aria-hidden="true">✦</span>
                    <h3>Ваш смаковий профіль</h3>
                  </div>
                  <span className="taste-card__status">• Активний</span>
                </div>
                <p className="taste-card__desc">
                  Параметри оновлюються автоматично після ваших оцінок страв, а також ви можете уточнити їх вручну.
                </p>
              </div>

              <div className="taste-card">
                <h3 className="taste-card__section-title">Смакові вподобання</h3>
                <p className="taste-card__desc">
                  Оберіть бажану інтенсивність кожного смаку за шкалою від 1 до 5.
                </p>

                <div className="taste-grid">
                  {TASTE_DIMENSIONS.map((dim) => (
                    <div key={dim.key} className="taste-dim">
                      <div className="taste-dim__head">
                        <strong>{dim.label}</strong>
                        <span>
                          {taste[dim.key]}/5 · {TASTE_LEVEL_LABELS[taste[dim.key]]}
                        </span>
                      </div>
                      <div className="taste-dim__scale" role="group" aria-label={dim.label}>
                        {[1, 2, 3, 4, 5].map((level) => (
                          <button
                            key={level}
                            type="button"
                            className={
                              taste[dim.key] === level
                                ? 'taste-dim__btn taste-dim__btn--active'
                                : 'taste-dim__btn'
                            }
                            onClick={() => {
                              setTasteSaved(false);
                              setTaste((prev) => ({ ...prev, [dim.key]: level }));
                            }}
                          >
                            {level}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="taste-card">
                <h3 className="taste-card__section-title">Улюблені кухні та категорії</h3>
                <p className="taste-card__desc">Можна обрати кілька варіантів.</p>

                <div className="taste-cuisines">
                  {CUISINE_OPTIONS.map((cuisine) => {
                    const selected = taste.cuisines.includes(cuisine);
                    return (
                      <button
                        key={cuisine}
                        type="button"
                        className={
                          selected
                            ? 'taste-cuisine-pill taste-cuisine-pill--active'
                            : 'taste-cuisine-pill'
                        }
                        onClick={() => toggleCuisine(cuisine)}
                      >
                        {selected ? `✓ ${cuisine}` : cuisine}
                      </button>
                    );
                  })}
                </div>

                {tasteSaved && (
                  <p className="profile-notice" role="status" style={{ marginTop: 14 }}>
                    Смаковий профіль збережено.
                  </p>
                )}

                <div className="taste-card__actions">
                  <button type="button" className="profile-cancel-btn" onClick={handleResetTaste}>
                    Скинути
                  </button>
                  <button type="button" className="profile-save-btn" onClick={handleSaveTaste}>
                    Зберегти смаковий профіль
                  </button>
                </div>
              </div>

              <div className="taste-card">
                <h3 className="taste-card__section-title">Обрані та приховані позиції</h3>
                <div className="profile-list-group">
                  <h4>Білий список страв ({prefs.whitelistDishes.length})</h4>
                  {prefs.whitelistDishes.length === 0 ? (
                    <p className="profile-list-empty">Поки що немає обраних страв.</p>
                  ) : (
                    <ul className="profile-pref-list">
                      {prefs.whitelistDishes.map((item) => (
                        <li key={item.id}>
                          <Link to={`/restaurants/${item.restaurantId}/dishes/${item.id}`}>
                            <strong>{item.title}</strong>
                            {item.restaurantName && <span>{item.restaurantName}</span>}
                          </Link>
                          <button type="button" onClick={() => setPrefs(toggleWhitelistDish(item))}>
                            Прибрати
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="profile-list-group">
                  <h4>Приховані страви ({prefs.blacklistDishes.length})</h4>
                  {prefs.blacklistDishes.length === 0 ? (
                    <p className="profile-list-empty">Прихованих страв немає.</p>
                  ) : (
                    <ul className="profile-pref-list">
                      {prefs.blacklistDishes.map((item) => (
                        <li key={item.id}>
                          <Link to={`/restaurants/${item.restaurantId}/dishes/${item.id}`}>
                            <strong>{item.title}</strong>
                            {item.restaurantName && <span>{item.restaurantName}</span>}
                          </Link>
                          <button type="button" onClick={() => setPrefs(toggleBlacklistDish(item))}>
                            Повернути
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="profile-list-group">
                  <h4>Приховані інгредієнти</h4>
                  <form className="profile-ingredient-add" onSubmit={handleAddBlacklistIngredient}>
                    <input
                      type="text"
                      placeholder="Наприклад, арахіс"
                      value={newIngredient}
                      onChange={(event) => setNewIngredient(event.target.value)}
                    />
                    <button type="submit">Додати</button>
                  </form>
                  {prefs.blacklistIngredients.length > 0 && (
                    <div className="profile-chips">
                      {prefs.blacklistIngredients.map((item) => (
                        <span key={item} className="profile-chip">
                          {item}
                          <button
                            type="button"
                            aria-label={`Видалити ${item}`}
                            onClick={() => setPrefs(removeBlacklistIngredient(item))}
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'reviews' && (
            <MyReviews key={session.user.id} session={session} />
          )}
        </div>
      </section>
    </main>
  );
}

export default Profile;
