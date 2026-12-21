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
          hidden={state.status !== 'ready' || disabled}
        />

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