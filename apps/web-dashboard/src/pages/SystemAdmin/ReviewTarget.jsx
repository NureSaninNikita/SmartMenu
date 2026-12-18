import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../api/axios';
import restaurantsService from '../../services/restaurantsService';

function ReviewTarget({ review }) {
  const [target, setTarget] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  const { dishId, restaurantId } = review;

  useEffect(() => {
    let active = true;

    async function loadTarget() {
      try {
        if (dishId != null) {
          const { data } = await api.get(
            `/dishes/${encodeURIComponent(dishId)}`,
          );

          if (active) {
            setTarget({
              dishName: data.title,
              restaurantId: data.restaurantId,
              restaurantName: data.restaurantName,
            });
          }
        } else if (restaurantId != null) {
          const restaurant =
            await restaurantsService.getRestaurantById(restaurantId);

          if (active && restaurant) {
            setTarget({
              restaurantId,
              restaurantName: restaurant.name,
            });
          }
        }
      } catch {
        if (active) setTarget(null);
      } finally {
        if (active) setIsLoading(false);
      }
    }

    loadTarget();

    return () => {
      active = false;
    };
  }, [dishId, restaurantId]);

  const resolvedRestaurantId = target?.restaurantId ?? restaurantId;

  return (
    <div className="admin-reviews__target">
      {dishId != null && (
        resolvedRestaurantId != null ? (
          <Link
            className="admin-reviews__dish"
            to={`/restaurants/${resolvedRestaurantId}/dishes/${dishId}`}
          >
            {target?.dishName || `Страва №${dishId}`} 
          </Link>
        ) : (
          <span className="admin-reviews__dish">
            {target?.dishName || `Страва №${dishId}`}
          </span>
        )
      )}

      {resolvedRestaurantId != null && (
        <Link to={`/restaurants/${resolvedRestaurantId}`}>
          {target?.restaurantName || `Заклад №${resolvedRestaurantId}`} 
        </Link>
      )}

      {isLoading && (
        <span className="admin-table__secondary">
          Завантажуємо назви…
        </span>
      )}

      {!isLoading && !target && (
        <span className="admin-table__secondary">
          Назва недоступна
        </span>
      )}
    </div>
  );
}

export default ReviewTarget;