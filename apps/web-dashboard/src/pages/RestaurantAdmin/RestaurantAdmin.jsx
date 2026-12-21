import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import restaurantsService from '../../services/restaurantsService';
import '../SystemAdmin/SystemAdmin.css';
import './RestaurantAdmin.css';

function GridIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" />
    </svg>
  );
}

function MenuBookIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 5.5A2.5 2.5 0 016.5 3H20v18H6.5A2.5 2.5 0 014 18.5v-13z" />
      <path d="M8 7h8M8 11h8M8 15h5" />
    </svg>
  );
}

function ToggleIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="2" y="7" width="20" height="10" rx="5" />
      <circle cx="17" cy="12" r="2.5" fill="currentColor" />
    </svg>
  );
}

function ChartIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 20h16M7 16v-5M12 16V7M17 16v-8" />
    </svg>
  );
}

function QrNavIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <path d="M14 14h3v3h-3zM19 14h2v2M14 19h2v2M18 19h3" />
    </svg>
  );
}

function StoreIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 10h18l-1.5-6h-15L3 10zM5 10v10h14V10M9 20v-6h6v6" />
    </svg>
  );
}

const sections = [
  {
    to: '/restaurant-admin/categories',
    title: 'Категорії',
    icon: GridIcon,
  },
  {
    to: '/restaurant-admin/dishes',
    title: 'Меню та стоп-лист',
    icon: MenuBookIcon,
  },
  {
    to: '/restaurant-admin/analytics',
    title: 'Аналітика',
    icon: ChartIcon,
  },
  {
    to: '/restaurant-admin/qr',
    title: 'QR-код меню',
    icon: QrNavIcon,
  },
];

function RestaurantAdmin({ session }) {
  const location = useLocation();
  const primaryRestaurantId = session?.user?.restaurantIds?.[0];
  const [primaryRestaurant, setPrimaryRestaurant] = useState(null);

  useEffect(() => {
    if (!primaryRestaurantId) return undefined;
    let active = true;
    restaurantsService
      .getRestaurantById(primaryRestaurantId)
      .then((data) => {
        if (active && data) setPrimaryRestaurant(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [primaryRestaurantId]);

  const currentSection = sections.find((item) =>
    location.pathname.startsWith(item.to)
  );

  return (
    <div className="restaurant-admin-layout">
      <aside className="restaurant-admin-layout__sidebar">
        <div className="restaurant-admin-layout__place-card">
          <span className="restaurant-admin-layout__place-icon">
            <StoreIcon />
          </span>
          <div className="restaurant-admin-layout__place-meta">
            <strong>
              {primaryRestaurant?.name ||
                (primaryRestaurantId
                  ? `Заклад №${primaryRestaurantId}`
                  : 'Панель закладу')}
            </strong>
            <small>
              {primaryRestaurant?.city
                ? `${primaryRestaurant.city}, Україна`
                : 'Керування закладом'}
            </small>
          </div>
        </div>

        <p className="restaurant-admin-layout__eyebrow">Керування</p>

        <nav
          className="restaurant-admin-layout__navigation"
          aria-label="Розділи панелі закладу"
        >
          {sections.map((section) => {
            const Icon = section.icon;
            return (
              <NavLink
                key={section.to}
                to={section.to}
                className={({ isActive }) =>
                  `restaurant-admin-layout__link${
                    isActive ? ' restaurant-admin-layout__link--active' : ''
                  }`
                }
              >
                <span className="restaurant-admin-layout__link-row">
                  <Icon />
                  <span>{section.title}</span>
                </span>
              </NavLink>
            );
          })}
        </nav>

        <Link className="restaurant-admin-layout__back" to="/profile">
          ← До кабінету
        </Link>
      </aside>

      <div className="restaurant-admin-layout__main">
        <div className="restaurant-admin-layout__breadcrumb" aria-label="Навігаційний шлях">
          <span>Панель ресторану</span>
          <span aria-hidden="true">›</span>
          <strong>
            {currentSection?.title ||
              primaryRestaurant?.name ||
              'Керування закладом'}
          </strong>
        </div>

        <div className="restaurant-admin-layout__content">
          <Outlet />
        </div>
      </div>
    </div>
  );
}

export default RestaurantAdmin;
