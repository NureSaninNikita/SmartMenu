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
      <button
        type="button"
        className="google-signin-btn"
        disabled
        title="Вхід через Google наразі недоступний"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
          <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
          <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
          <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" />
          <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
        </svg>
        <span>Увійти через Google</span>
      </button>
    );
  }

  return <div ref={containerRef} className="google-signin-wrap" aria-label="Увійти через Google" />;
}

export default GoogleSignIn;
