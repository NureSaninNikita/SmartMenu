import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { createRecommendationTracking } from '../../services/recommendationEventsService';

function TrackedRecommendationLink({
  dishId,
  kind,
  token,
  children,
  ...linkProps
}) {
  const linkRef = useRef(null);
  const [tracking] = useState(() =>
    createRecommendationTracking({ dishId, kind, token }),
  );

  useEffect(() => {
    const element = linkRef.current;
    if (!element) return undefined;

    let timer;
    let sufficientlyVisible = false;
    let recorded = false;
    let pending = false;

    function stopTimer() {
      window.clearTimeout(timer);
      timer = undefined;
    }

    function updateTimer() {
      stopTimer();

      if (
        recorded ||
        pending ||
        !sufficientlyVisible ||
        document.visibilityState !== 'visible'
      ) {
        return;
      }

      timer = window.setTimeout(() => {
        pending = true;

        tracking.impression()
          .then(() => {
            recorded = true;
          })
          .catch(() => {})
          .finally(() => {
            pending = false;
          });
      }, 1000);
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        sufficientlyVisible =
          entry.isIntersecting && entry.intersectionRatio >= 0.5;

        updateTimer();
      },
      { threshold: [0, 0.5] },
    );

    observer.observe(element);
    document.addEventListener('visibilitychange', updateTimer);

    return () => {
      stopTimer();
      observer.disconnect();
      document.removeEventListener('visibilitychange', updateTimer);
    };
  }, [tracking]);

  function trackClick() {
    tracking.click().catch(() => {});
  }

  return (
    <Link
      {...linkProps}
      ref={linkRef}
      onClick={trackClick}
      onAuxClick={(event) => {
        if (event.button === 1) trackClick();
      }}
    >
      {children}
    </Link>
  );
}

export default TrackedRecommendationLink;