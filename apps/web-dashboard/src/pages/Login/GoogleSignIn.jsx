import { useEffect, useRef, useState } from 'react';
import './GoogleSignIn.css';

const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim();

let credentialHandler = null;
let initialized = false;

function initializeGoogle() {
  const googleId = window.google.accounts.id;

  if (!initialized) {
    googleId.initialize({
      client_id: clientId,
      auto_select: false,
      ux_mode: 'popup',
      callback: (response) => {
        credentialHandler?.(response);
      },
    });

    initialized = true;
  }

  return googleId;
}

function GoogleSignIn({ onCredential, disabled = false }) {
  const containerRef = useRef(null);
  const callbackRef = useRef(onCredential);
  const disabledRef = useRef(disabled);

  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState({
    status: clientId ? 'loading' : 'unavailable',
    message: clientId ? '' : 'Вхід через Google наразі не налаштований.',
  });

  useEffect(() => {
    callbackRef.current = onCredential;
  }, [onCredential]);

  useEffect(() => {
    disabledRef.current = disabled;
  }, [disabled]);

  useEffect(() => {
    if (!clientId) return undefined;

    let active = true;
    let timeoutId;
    let script;

    const handler = (response) => {
      if (!active || disabledRef.current) return;

      if (!response.credential) {
        setState({
          status: 'error',
          message: 'Не отримано підтвердження Google. Спробуйте ще раз.',
        });
        return;
      }

      callbackRef.current(response.credential);
    };

    credentialHandler = handler;

    function showError() {
      if (!active) return;

      window.clearTimeout(timeoutId);

      setState({
        status: 'error',
        message:
          'Не вдалося завантажити Google-вхід. Ви можете увійти через email або повторити спробу.',
      });
    }

    function renderButton() {
      if (!active) return;

      if (!window.google?.accounts?.id) {
        showError();
        return;
      }

      window.clearTimeout(timeoutId);

      try {
        const googleId = initializeGoogle();
        const container = containerRef.current;

        container.replaceChildren();

        googleId.renderButton(container, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          text: 'signin_with',
          shape: 'pill',
          logo_alignment: 'left',
          locale: 'uk',
          width: Math.min(
            400,
            Math.floor(container.parentElement.getBoundingClientRect().width),
          ),
        });

        setState({ status: 'ready', message: '' });
      } catch {
        showError();
      }
    }

    function handleScriptError() {
      script?.remove();
      showError();
    }

    if (window.google?.accounts?.id) {
      renderButton();
    } else {
      script = document.querySelector('script[data-smartmenu-google]');

      const isNew = !script;

      if (isNew) {
        script = document.createElement('script');
        script.src = 'https://accounts.google.com/gsi/client?hl=uk';
        script.async = true;
        script.dataset.smartmenuGoogle = 'true';
      }

      script.addEventListener('load', renderButton);
      script.addEventListener('error', handleScriptError);

      timeoutId = window.setTimeout(() => {
        if (!window.google?.accounts?.id) {
          script?.remove();
          showError();
        }
      }, 15000);

      if (isNew) {
        document.head.appendChild(script);
      }
    }

    return () => {
      active = false;
      window.clearTimeout(timeoutId);
      script?.removeEventListener('load', renderButton);
      script?.removeEventListener('error', handleScriptError);

      if (credentialHandler === handler) {
        credentialHandler = null;
      }
    };
  }, [attempt]);

  return (
    <div className="google-sign-in">
      <div className="google-sign-in__divider">
        <span>або</span>
      </div>

      <div
        className="google-sign-in__button"
        aria-busy={disabled || state.status === 'loading'}
      >
        <div
          ref={containerRef}
          aria-label="Увійти через Google"
          hidden={state.status !== 'ready' || disabled}
        />

        {state.status === 'unavailable' && !disabled && (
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
        )}

        {disabled ? (
          <p role="status">Виконуємо вхід…</p>
        ) : state.status === 'loading' ? (
          <p role="status">Завантажуємо Google-вхід…</p>
        ) : null}
      </div>

      {state.message && (
        <p
          className="google-sign-in__message"
          role={state.status === 'error' ? 'alert' : 'status'}
        >
          {state.message}
        </p>
      )}

      {state.status === 'error' && !disabled && (
        <button
          className="google-sign-in__retry"
          type="button"
          onClick={() => {
            setState({ status: 'loading', message: '' });
            setAttempt((current) => current + 1);
          }}
        >
          Спробувати ще раз
        </button>
      )}
    </div>
  );
}

export default GoogleSignIn;
