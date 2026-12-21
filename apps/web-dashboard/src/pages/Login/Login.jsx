import { useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { SmartMenuMark } from '../../components/Header/Header';
import authService from '../../services/authService';
import { apiErrorMessage } from '../../services/apiError';
import GoogleSignIn from './GoogleSignIn';
import './Login.css';
import { loginDestination } from '../../services/loginDestination';

function EyeIcon({ visible }) {
  return visible ? (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M3 3l18 18" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M10.58 10.58A2 2 0 0013.42 13.42" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M9.88 5.09A10.9 10.9 0 0112 4.9c5 0 9.27 3.11 11 7.5a11.8 11.8 0 01-4.08 5.29" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M6.61 6.61A11.8 11.8 0 001 12.4c1.73 4.39 6 7.5 11 7.5 1.55 0 3.03-.3 4.38-.84" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  ) : (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M1 12s4-7.5 11-7.5S23 12 23 12s-4 7.5-11 7.5S1 12 1 12z" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

function Login({ isModal = false, initialEmail = '', onClose, onSwitchToRegister }) {
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState(() => initialEmail || location.state?.email || '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const operationRef = useRef(false);

  function closeDialog() {
    if (operationRef.current) return;

    if (onClose) {
      onClose();
    } else {
      navigate('/');
    }
  }

  function completeLogin(session) {
    const user = session.user;

    if (isModal) {
      onClose?.();

      if (
        user.role === 'SystemAdmin' ||
        user.role === 'RestaurantAdmin'
      ) {
        navigate(loginDestination(user), { replace: true });
      }

      return;
    }

    navigate(
      loginDestination(user, location.state?.from),
      { replace: true },
    );
  }

  async function performLogin(action, fallbackMessage) {
    if (operationRef.current) return;

    operationRef.current = true;
    setSubmitting(true);
    setError('');

    try {
      const session = await action();
      completeLogin(session);
    } catch (failure) {
      setError(apiErrorMessage(failure, fallbackMessage));
    } finally {
      operationRef.current = false;
      setSubmitting(false);
    }
  }

  function handleSubmit(event) {
    event.preventDefault();

    if (operationRef.current) return;

    const trimmedEmail = email.trim();

    if (!trimmedEmail || !password) {
      setError('Вкажіть email та пароль.');
      return;
    }

    return performLogin(
      () => authService.login({
        email: trimmedEmail,
        password,
      }),
      'Не вдалося увійти.',
    );
  }

  function handleGoogleCredential(idToken) {
    if (operationRef.current) return;

    if (!idToken) {
      setError('Не отримано підтвердження Google. Спробуйте ще раз.');
      return;
    }

    return performLogin(
      () => authService.loginWithGoogle(idToken),
      'Не вдалося увійти через Google.',
    );
  }

  return (
    <div
      className={isModal ? 'auth-modal-backdrop' : 'auth-modal-backdrop auth-modal-backdrop--page'}
      role={isModal ? 'dialog' : undefined}
      aria-modal={isModal ? 'true' : undefined}
      aria-labelledby="login-title"
      onClick={(event) => {
        if (isModal && event.target === event.currentTarget) closeDialog();
      }}
    >
      <section className="login-card">
        {isModal && (
          <button
            type="button"
            className="login-card__close"
            aria-label="Закрити"
            disabled={submitting}
            onClick={closeDialog}
          >
            ×
          </button>
        )}

        <div className="login-card__header">
          <div className="login-card__brand">
            <SmartMenuMark />
            <span className="login-card__wordmark">
              Smart<span>Menu</span>
            </span>
          </div>

          <h1 id="login-title">Вхід до SmartMenu</h1>

          <p className="login-card__intro">
            Ваші улюблені страви та рекомендації за смаком.
          </p>
        </div>

        <form
          className="login-form"
          onSubmit={handleSubmit}
          aria-busy={submitting}
        >
          <fieldset disabled={submitting}>
            <div className="login-form__field">
              <label htmlFor="login-email">Email</label>
              <input
                id="login-email"
                name="email"
                type="email"
                autoComplete="username"
                required
                maxLength={320}
                placeholder="ім'я@пошта.укр"
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                  setError('');
                }}
              />
            </div>

            <div className="login-form__field">
              <label htmlFor="login-password">Пароль</label>

              <div className="login-form__password">
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  placeholder="Введіть пароль"
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value);
                    setError('');
                  }}
                />

                <button
                  className="login-form__visibility"
                  type="button"
                  aria-label={showPassword ? 'Сховати пароль' : 'Показати пароль'}
                  aria-controls="login-password"
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((current) => !current)}
                >
                  <EyeIcon visible={showPassword} />
                </button>
              </div>
            </div>

            {error && (
              <p className="login-form__error" role="alert">
                {error}
              </p>
            )}

            <button className="login-card__submit" type="submit">
              {submitting ? 'Входимо…' : 'Увійти'}
            </button>
          </fieldset>
        </form>

        <div className="login-card__google">
          <GoogleSignIn onCredential={handleGoogleCredential} disabled={submitting} />
        </div>

        <div className="login-card__guest-wrap">
          <Link
            to="/restaurants"
            className="login-card__guest-link"
            aria-disabled={submitting}
            onClick={(event) => {
              if (operationRef.current) {
                event.preventDefault();
                return;
              }
              if (isModal) onClose?.();
            }}
          >
            Продовжити як гість
          </Link>
        </div>

        <p className="login-card__footer">
          Уперше в SmartMenu?{' '}
          {onSwitchToRegister ? (
            <button
              type="button"
              className="login-card__switch-btn"
              disabled={submitting}
              onClick={onSwitchToRegister}
            >
              Створити акаунт
            </button>
          ) : (
            <Link
              to="/register"
              state={{ from: location.state?.from }}
              aria-disabled={submitting}
              onClick={(event) => {
                if (operationRef.current) event.preventDefault();
              }}
            >
              Створити акаунт
            </Link>
          )}
        </p>
      </section>
    </div>
  );
}

export default Login;
