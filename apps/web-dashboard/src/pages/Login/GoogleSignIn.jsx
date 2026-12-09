import { useEffect, useRef, useState } from 'react';

const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;

function GoogleSignIn({ onCredential, disabled }) {
  const containerRef = useRef(null);
  const callbackRef = useRef(onCredential);
  const disabledRef = useRef(disabled);
  const [unavailable, setUnavailable] = useState(!clientId);

  useEffect(() => { callbackRef.current = onCredential; }, [onCredential]);
  useEffect(() => { disabledRef.current = disabled; }, [disabled]);

  useEffect(() => {
    if (!clientId) return undefined;
    let active = true;

    function renderButton() {
      if (!active || !containerRef.current || !window.google?.accounts?.id) return;
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: (response) => {
          if (!disabledRef.current && response.credential) {
            callbackRef.current(response.credential);
          }
        },
      });
      containerRef.current.replaceChildren();
      window.google.accounts.id.renderButton(containerRef.current, {
        text: 'signin_with',
        size: 'large',
      });
      setUnavailable(false);
    }

    if (window.google?.accounts?.id) {
      renderButton();
    } else {
      let script = document.querySelector('script[data-smartmenu-google]');
      if (!script) {
        script = document.createElement('script');
        script.src = 'https://accounts.google.com/gsi/client';
        script.async = true;
        script.dataset.smartmenuGoogle = 'true';
        document.head.appendChild(script);
      }
      const handleError = () => {
        if (active) setUnavailable(true);
        script.remove();
      };
      script.addEventListener('load', renderButton);
      script.addEventListener('error', handleError);

      return () => {
        active = false;
        script.removeEventListener('load', renderButton);
        script.removeEventListener('error', handleError);
      };
    }

    return () => {
      active = false;
    };
  }, []);

  if (unavailable) {
    return (
      <button type="button" disabled title="Вхід через Google наразі недоступний">
        Увійти через Google
      </button>
    );
  }

  return <div ref={containerRef} aria-label="Увійти через Google" />;
}

export default GoogleSignIn;
