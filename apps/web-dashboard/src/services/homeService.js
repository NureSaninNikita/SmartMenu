import api from '../api/axios';
import { imageUrl } from './dishesService';

async function getCollections({ signal } = {}) {
  const { data } = await api.get('/home/collections', { signal });
  return {
    popularDishes: data.popularDishes.map((dish) => ({
      ...dish,
      imageUrl: imageUrl(dish.imageUrl),
    })),
    recommendedRestaurants: data.recommendedRestaurants.map((item) => ({
      ...item.restaurant,
      logoUrl: imageUrl(item.restaurant.logoUrl),
      previewImageUrl: imageUrl(item.previewImageUrl),
    })),
  };
}

export default { getCollections };
