import { useEffect, useRef, useState } from 'react';

function useGeolocation() {
  const [coordinates, setCoordinates] = useState(null);
  const [isLocating, setIsLocating] = useState(false);
  const [message, setMessage] = useState('');
  const activeRef = useRef(false);
  const pendingRef = useRef(false);
  const requestRef = useRef(0);

  useEffect(() => {
    activeRef.current = true;

    return () => {
      activeRef.current = false;
      requestRef.current += 1;
    };
  }, []);

  function requestLocation() {
    if (pendingRef.current) return;

    if (!navigator.geolocation) {
      setMessage('Браузер не підтримує геолокацію. Оберіть місто вручну.');
      return;
    }

    const requestId = ++requestRef.current;

    pendingRef.current = true;
    setIsLocating(true);
    setMessage('Визначаємо ваше місцезнаходження…');

    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (!activeRef.current || requestRef.current !== requestId) return;

        pendingRef.current = false;
        setIsLocating(false);
        setCoordinates({
          lat: position.coords.latitude,
          lon: position.coords.longitude,
        });
        setMessage('Місцезнаходження визначено.');
      },
      (error) => {
        if (!activeRef.current || requestRef.current !== requestId) return;

        pendingRef.current = false;
        setIsLocating(false);

        const messages = {
          1: 'Доступ до геолокації заборонено. Оберіть місто вручну.',
          2: 'Не вдалося визначити місцезнаходження. Оберіть місто або спробуйте ще раз.',
          3: 'Час очікування вичерпано. Оберіть місто або спробуйте ще раз.',
        };

        setMessage(messages[error.code] || 'Геолокація недоступна.');
      },
      {
        timeout: 10000,
        maximumAge: 60000,
        enableHighAccuracy: false,
      },
    );
  }

  function clearLocation() {
    requestRef.current += 1;
    pendingRef.current = false;
    setCoordinates(null);
    setIsLocating(false);
    setMessage('');
  }

  return {
    coordinates,
    isLocating,
    message,
    requestLocation,
    clearLocation,
  };
}

export default useGeolocation;