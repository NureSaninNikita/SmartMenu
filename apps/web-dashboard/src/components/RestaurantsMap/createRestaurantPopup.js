import { imageUrl } from '../../services/dishesService';
import { isRestaurantOpenNow } from '../../services/restaurantsService';

function appendText(parent, tag, className, text) {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  parent.append(element);

  return element;
}

function createRestaurantPopup(restaurant, navigate) {
  const card = document.createElement('article');
  card.className = 'map-restaurant';

  const photoUrl = restaurant.logoUrl || restaurant.previewImageUrl;

  if (photoUrl) {
    const image = document.createElement('img');
    image.className = 'map-restaurant__image';
    image.src = imageUrl(photoUrl);
    image.alt = restaurant.name;
    image.loading = 'lazy';

    image.addEventListener('error', () => image.remove(), { once: true });

    card.append(image);
  }

  const body = document.createElement('div');
  body.className = 'map-restaurant__body';
  card.append(body);

  if (restaurant.city) {
    appendText(body, 'span', 'map-restaurant__city', restaurant.city);
  }

  appendText(body, 'h3', 'map-restaurant__name', restaurant.name);

  if (restaurant.address) {
    appendText(body, 'p', 'map-restaurant__address', restaurant.address);
  }

  const details = document.createElement('div');
  details.className = 'map-restaurant__details';
  body.append(details);

  const open = isRestaurantOpenNow(restaurant.openingHoursJson);

  if (open !== null) {
    appendText(
      details,
      'span',
      `map-restaurant__status ${
        open ? 'map-restaurant__status--open' : ''
      }`,
      open ? 'Відкрито зараз' : 'Зараз зачинено',
    );
  }

  if (restaurant.distanceKm != null) {
    const distance = new Intl.NumberFormat('uk-UA', {
      maximumFractionDigits: 2,
    }).format(restaurant.distanceKm);

    appendText(
      details,
      'span',
      'map-restaurant__distance',
      `${distance} км від вас`,
    );
  }

  const path = `/restaurants/${encodeURIComponent(restaurant.id)}`;
  const link = appendText(
    body,
    'a',
    'map-restaurant__link',
    'Переглянути меню',
  );

  link.href = path;

  link.addEventListener('click', (event) => {
    if (
      event.button !== 0 ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }

    event.preventDefault();
    navigate(path);
  });

  return card;
}

export default createRestaurantPopup;