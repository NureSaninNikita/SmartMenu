import { useState } from 'react';
import { Link } from 'react-router-dom';
import './MenuDish.css';

function MenuDish({ dish }) {
  const [failedImage, setFailedImage] = useState(null);

  const hasImage = dish.imageUrl && failedImage !== dish.imageUrl;
  const isUnavailable = dish.status === 'Unavailable';

  const price = dish.price == null
    ? 'Ціну не вказано'
    : new Intl.NumberFormat('uk-UA', {
        style: 'currency',
        currency: dish.currency || 'UAH',
        maximumFractionDigits: 2,
      }).format(dish.price);

  return (
    <Link
      className={`menu-dish${isUnavailable ? ' menu-dish--unavailable' : ''}`}
      to={`/restaurants/${dish.restaurantId}/dishes/${dish.id}`}
    >
      <div className="menu-dish__image-container">
        {hasImage ? (
          <img
            className="menu-dish__image"
            src={dish.imageUrl}
            alt={dish.title}
            loading="lazy"
            onError={() => setFailedImage(dish.imageUrl)}
          />
        ) : (
          <span className="menu-dish__placeholder">Фото відсутнє</span>
        )}

        {isUnavailable && (
          <span className="menu-dish__unavailable-badge">Недоступно</span>
        )}
      </div>

      <div className="menu-dish__content">
        <h3 className="menu-dish__title">{dish.title}</h3>

        <div className="menu-dish__meta-row">
          <span className="menu-dish__weight">
            {dish.weight != null ? `${dish.weight} г` : ''}
          </span>
          <strong className="menu-dish__price">{price}</strong>
        </div>

        <div className="menu-dish__tags-row">
          {dish.category && (
            <span className="menu-dish__tag-pill">{dish.category}</span>
          )}
          {isUnavailable && (
            <span className="menu-dish__status menu-dish__status--unavailable">
              Недоступно
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}

export default MenuDish;
