import { useLayoutEffect, useRef } from 'react';
import './ActiveFilters.css';

function ActiveFilters({ filters, onRemove, onReset }) {
  const barRef = useRef(null);
  const hasFilters = filters.length > 0;

  useLayoutEffect(() => {
    if (!hasFilters) return undefined;
    const header = document.querySelector('.header');
    const bar = barRef.current;
    if (!header || !bar) return undefined;

    // The header wraps on mobile and for admin accounts; measure its real height.
    const updateOffset = () => {
      bar.style.setProperty('--filters-header-height', `${header.getBoundingClientRect().height}px`);
    };
    updateOffset();
    const observer = new ResizeObserver(updateOffset);
    observer.observe(header);
    return () => observer.disconnect();
  }, [hasFilters]);

  if (!hasFilters) return null;

  return (
    <section ref={barRef} className="active-filters" aria-label="Вибрані фільтри">
      <span className="active-filters__count" role="status">
        Активних: {filters.length}
      </span>
      <div className="active-filters__chips">
        {filters.map((filter) => (
          <button
            key={filter.id}
            type="button"
            className="active-filters__chip"
            aria-label={`Прибрати фільтр: ${filter.label}`}
            onClick={() => onRemove(filter)}
          >
            <span>{filter.label}</span>
            <span className="active-filters__cross" aria-hidden="true">×</span>
          </button>
        ))}
      </div>
      <button type="button" className="active-filters__reset" onClick={onReset}>
        Скинути всі
      </button>
    </section>
  );
}

export default ActiveFilters;
