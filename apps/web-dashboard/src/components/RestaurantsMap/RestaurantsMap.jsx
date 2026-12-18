import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import 'leaflet/dist/leaflet.css';
import './RestaurantsMap.css';
import createRestaurantPopup from './createRestaurantPopup';

function coordinatesOf(restaurant) {
  if (
    restaurant.latitude == null ||
    restaurant.longitude == null ||
    restaurant.latitude === '' ||
    restaurant.longitude === ''
  ) {
    return null;
  }

  const latitude = Number(restaurant.latitude);
  const longitude = Number(restaurant.longitude);

  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return null;
  }

  return [latitude, longitude];
}

function RestaurantsMap({ restaurants, userCoords }) {
  const containerRef = useRef(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const navigate = useNavigate();

  const mappedRestaurants = restaurants.filter(
    (restaurant) => coordinatesOf(restaurant) !== null,
  );

  useEffect(() => {
    let active = true;
    let map;
    let observer;

    async function initialize() {
      try {
        const module = await import('leaflet');

        if (!active) return;

        const L = module.default || module;

        map = L.map(containerRef.current, {
          scrollWheelZoom: false,
        });

        const tiles = L.tileLayer(
          'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
          {
            maxZoom: 19,
            attribution:
              '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
          },
        );

        tiles.on('tileerror', () => {
          if (active) {
            setError(
              'Частина карти не завантажилася. Список закладів залишається доступним.',
            );
          }
        });

        tiles.addTo(map);

        const points = [];

        const icon = L.divIcon({
          className: 'restaurants-map__marker',
          html: '<span></span>',
          iconSize: [28, 28],
          iconAnchor: [14, 14],
          popupAnchor: [0, -14],
        });

        for (const restaurant of restaurants) {
          const coordinates = coordinatesOf(restaurant);

          if (!coordinates) continue;

          points.push(coordinates);

          L.marker(coordinates, {
            icon,
            title: restaurant.name,
            alt: restaurant.name,
          })
            .addTo(map)
            .bindPopup(createRestaurantPopup(restaurant, navigate), {
                className: 'restaurant-map-popup',
                maxWidth: 300,
                minWidth: 240,
                });
        }

        if (userCoords) {
          const position = [userCoords.lat, userCoords.lon];

          points.push(position);

          L.circleMarker(position, {
            radius: 8,
            color: '#fff',
            weight: 3,
            fillColor: '#2878d0',
            fillOpacity: 1,
          })
            .addTo(map)
            .bindTooltip('Ваше місцезнаходження');
        }

        if (points.length === 1) {
          map.setView(points[0], 14);
        } else if (points.length > 1) {
          map.fitBounds(points, {
            padding: [32, 32],
            maxZoom: 15,
          });
        } else {
          map.setView([49, 31], 6);
        }

        observer = new ResizeObserver(() => {
          map.invalidateSize();
        });

        observer.observe(containerRef.current);
      } catch {
        observer?.disconnect();
        map?.remove();
        map = null;

        if (active) {
          setError(
            'Не вдалося відкрити карту. Скористайтеся списком закладів.',
          );
        }
      }
    }

    initialize();

    return () => {
      active = false;
      observer?.disconnect();
      map?.remove();
    };
  }, [restaurants, userCoords, navigate, attempt]);

  return (
    <section className="restaurants-map" aria-label="Карта закладів">
      <div className="restaurants-map__heading">
        <h2>Заклади на карті</h2>
        <span>З координатами: {mappedRestaurants.length}</span>
      </div>

      {error && (
        <div className="restaurants-map__message" role="alert">
          <p>{error}</p>
          <button
            className="restaurants-page__clear"
            type="button"
            onClick={() => {
              setError('');
              setAttempt((current) => current + 1);
            }}
          >
            Спробувати ще раз
          </button>
        </div>
      )}

      {mappedRestaurants.length === 0 && (
        <p className="restaurants-map__note">
          Для знайдених закладів координати не вказані.
        </p>
      )}

      <div
        ref={containerRef}
        className="restaurants-map__canvas"
        aria-label="Інтерактивна карта закладів"
      />
    </section>
  );
}

export default RestaurantsMap;