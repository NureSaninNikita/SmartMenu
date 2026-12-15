import { Link, NavLink, Outlet } from 'react-router-dom';
import '../SystemAdmin/SystemAdmin.css';
import './RestaurantAdmin.css';

const sections = [
  {
  to: '/restaurant-admin/analytics',
  title: 'Статистика',
  description: 'Оцінки та популярність',
  },
  {
    to: '/restaurant-admin/categories',
    title: 'Категорії меню',
    description: 'Назви та порядок',
  },
  {
    to: '/restaurant-admin/dishes',
    title: 'Страви',
    description: 'Склад, ціни та фото',
  },
  {
    to: '/restaurant-admin/availability',
    title: 'Наявність страв',
    description: 'Доступність у меню',
  },
];

function RestaurantAdmin() {
  return (
    <div className="restaurant-admin-layout">
      <aside className="restaurant-admin-layout__sidebar">
        <div className="restaurant-admin-layout__heading">
          <p className="restaurant-admin-layout__eyebrow">
            Керування закладом
          </p>
          <h2>Панель закладу</h2>
        </div>

        <nav
          className="restaurant-admin-layout__navigation"
          aria-label="Розділи панелі закладу"
        >
          {sections.map((section) => (
            <NavLink
              key={section.to}
              to={section.to}
              className={({ isActive }) =>
                `restaurant-admin-layout__link${
                  isActive ? ' restaurant-admin-layout__link--active' : ''
                }`
              }
            >
              <span>{section.title}</span>
              <small>{section.description}</small>
            </NavLink>
          ))}
        </nav>

        <Link
          className="restaurant-admin-layout__back"
          to="/profile"
        >
          ← До кабінету
        </Link>
      </aside>

      <div className="restaurant-admin-layout__content">
        <Outlet />
      </div>
    </div>
  );
}

export default RestaurantAdmin;