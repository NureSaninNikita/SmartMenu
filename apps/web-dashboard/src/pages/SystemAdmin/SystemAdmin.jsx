import { Link, useSearchParams } from 'react-router-dom';
import AdminRestaurants from './AdminRestaurants';
import AdminAccounts from './AdminAccounts';
import AdminReviews from './AdminReviews';
import './SystemAdmin.css';

function StoreModIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 10h18l-1.5-6h-15L3 10zM5 10v10h14V10M9 20v-6h6v6" />
    </svg>
  );
}

function ReviewModIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 12a8.5 8.5 0 01-12.5 7.5L3 21l1.5-5A8.5 8.5 0 1121 12z" />
    </svg>
  );
}

function UsersIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="9" cy="8" r="3.5" />
      <path d="M3 19a6 6 0 0112 0M16 11a3 3 0 100-6M21 19a5 5 0 00-4-4.9" />
    </svg>
  );
}

const SECTIONS = [
  { id: 'restaurants', label: 'Модерація закладів', crumb: 'Заклади', icon: StoreModIcon },
  { id: 'reviews', label: 'Модерація відгуків', crumb: 'Відгуки', icon: ReviewModIcon },
  { id: 'accounts', label: 'Акаунти', crumb: 'Акаунти', icon: UsersIcon },
];

function SystemAdmin({ currentUserId, session }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedSection = searchParams.get('section');

  const section = ['accounts', 'reviews'].includes(requestedSection)
    ? requestedSection
    : 'restaurants';

  const currentMeta = SECTIONS.find((item) => item.id === section) || SECTIONS[0];

  function changeSection(nextSection) {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);

      if (nextSection === 'restaurants') {
        next.delete('section');
      } else {
        next.set('section', nextSection);
      }

      return next;
    });
  }

  const user = session?.user;
  const fullName = user
    ? `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email
    : 'Системний адміністратор';
  const initials = user
    ? `${user.firstName?.[0] || ''}${user.lastName?.[0] || ''}`.trim().toLocaleUpperCase('uk-UA') || 'SA'
    : 'SA';

  return (
    <div className="sys-admin-shell">
      <aside className="sys-admin-sidebar">
        <p className="sys-admin-sidebar__eyebrow">Керування</p>

        <nav className="sys-admin-sidebar__nav" aria-label="Розділи адміністрування">
          {SECTIONS.map((item) => {
            const Icon = item.icon;
            const isActive = section === item.id;
            return (
              <button
                key={item.id}
                className={`sys-admin-sidebar__btn${
                  isActive ? ' sys-admin-sidebar__btn--active' : ''
                }`}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => changeSection(item.id)}
              >
                <Icon />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="sys-admin-sidebar__footer">
          <div className="sys-admin-sidebar__user">
            <span className="sys-admin-sidebar__avatar" aria-hidden="true">
              {initials}
            </span>
            <div>
              <strong>{fullName}</strong>
              <small>Системний адміністратор</small>
            </div>
          </div>

          <Link className="sys-admin-sidebar__back" to="/profile">
            ← До кабінету
          </Link>
        </div>
      </aside>

      <div className="sys-admin-main">
        <div className="sys-admin-breadcrumb" aria-label="Навігаційний шлях">
          <span>Адміністрування</span>
          <span aria-hidden="true">›</span>
          <strong>{currentMeta.crumb}</strong>
        </div>

        <main className="admin-page system-admin">
          {section === 'restaurants' && <AdminRestaurants />}

          {section === 'accounts' && (
            <AdminAccounts currentUserId={currentUserId} />
          )}

          {section === 'reviews' && <AdminReviews />}
        </main>
      </div>
    </div>
  );
}

export default SystemAdmin;
