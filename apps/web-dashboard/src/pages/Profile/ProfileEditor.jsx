import { useEffect, useRef, useState } from 'react';
import UserAvatar from '../../components/UserAvatar/UserAvatar';
import { imageUrl } from '../../services/dishesService';
import profileService from '../../services/profileService';
import { apiErrorMessage } from '../../services/apiError';

const AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
const ROLE_LABELS = {
  RegisteredUser: 'Зареєстрований користувач',
  RestaurantAdmin: 'Адміністратор закладу',
  SystemAdmin: 'Системний адміністратор',
};

function valuesFrom(user) {
  return {
    firstName: user.firstName || '',
    lastName: user.lastName || '',
    phoneNumber: user.phoneNumber || '',
  };
}

function normalizePhone(value) {
  return value.trim().replace(/[\s()-]/g, '');
}

function validate(values) {
  const errors = {};
  if (!values.firstName.trim()) errors.firstName = 'Вкажіть ім’я.';
  else if (values.firstName.trim().length > 100) errors.firstName = 'Ім’я не може перевищувати 100 символів.';

  if (!values.lastName.trim()) errors.lastName = 'Вкажіть прізвище.';
  else if (values.lastName.trim().length > 100) errors.lastName = 'Прізвище не може перевищувати 100 символів.';

  if (values.phoneNumber.trim() && (
    values.phoneNumber.length > 32 ||
    !/^\+[1-9][0-9]{6,14}$/.test(normalizePhone(values.phoneNumber))
  )) {
    errors.phoneNumber = 'Вкажіть номер у міжнародному форматі, наприклад +380501234567.';
  }
  return errors;
}

function serverFieldErrors(failure) {
  const result = {};
  const errors = failure.response?.data?.errors || {};
  for (const field of ['firstName', 'lastName', 'phoneNumber']) {
    const key = Object.keys(errors).find((name) => name.toLowerCase() === field.toLowerCase());
    if (key) result[field] = [errors[key]].flat().filter(Boolean).join(' ');
  }
  if (failure.response?.status === 409) {
    result.phoneNumber = failure.response.data?.title || 'Цей номер телефону вже використовується.';
  }
  return result;
}

function ProfileEditor({ session }) {
  const { user, token } = session;
  const savedValues = valuesFrom(user);
  const [draft, setDraft] = useState(null);
  const values = draft || savedValues;
  const [fieldErrors, setFieldErrors] = useState({});
  const [avatar, setAvatar] = useState(null);
  const [preview, setPreview] = useState(null);
  const [avatarError, setAvatarError] = useState('');
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);
  const formRef = useRef(null);
  const operationRef = useRef(false);

  const dataChanged = Object.keys(savedValues).some((key) => values[key] !== savedValues[key]);
  const dirty = dataChanged || Boolean(avatar || avatarError);

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  function changeField(event) {
    const { name, value } = event.target;
    const next = { ...values, [name]: value };
    setDraft(next);
    if (fieldErrors[name]) {
      setFieldErrors((current) => ({ ...current, [name]: validate(next)[name] || '' }));
    }
    setNotice(null);
  }

  function clearAvatarSelection() {
    setAvatar(null);
    setPreview(null);
    setAvatarError('');
    if (fileRef.current) fileRef.current.value = '';
  }

  function cancel() {
    setDraft(null);
    clearAvatarSelection();
    setFieldErrors({});
    setNotice(null);
  }

  function chooseAvatar(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    clearAvatarSelection();
    setNotice(null);

    if (!AVATAR_TYPES.includes(file.type)) {
      setAvatarError('Виберіть фото у форматі JPG, PNG або WebP.');
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      setAvatarError('Розмір фото не повинен перевищувати 2 МБ.');
      return;
    }
    if (file.size === 0) {
      setAvatarError('Файл порожній. Виберіть інше фото.');
      return;
    }

    setAvatar(file);
    setPreview(URL.createObjectURL(file));
  }

  async function save(event) {
    event.preventDefault();
    if (operationRef.current || !dirty) return;

    const errors = validate(values);
    setFieldErrors(errors);
    setNotice(null);
    if (Object.keys(errors).length || avatarError) {
      const first = Object.keys(errors)[0];
      if (first) formRef.current.elements.namedItem(first)?.focus();
      return;
    }

    operationRef.current = true;
    setBusy(true);
    let dataSaved = false;
    try {
      if (dataChanged) {
        await profileService.updateProfile({
          firstName: values.firstName.trim(),
          lastName: values.lastName.trim(),
          phoneNumber: normalizePhone(values.phoneNumber) || null,
        }, token);
        setDraft(null);
        dataSaved = true;
      }

      if (avatar) {
        await profileService.uploadAvatar(avatar, token);
        clearAvatarSelection();
      }
      setDraft(null);
      setNotice({ type: 'success', text: 'Зміни успішно збережено.' });
    } catch (failure) {
      if (!dataSaved && dataChanged) setFieldErrors(serverFieldErrors(failure));
      const message = apiErrorMessage(failure, 'Не вдалося зберегти зміни.')
        || 'Сесію змінено. Увійдіть знову.';
      setNotice({
        type: 'error',
        text: dataSaved
          ? `Особисті дані збережено, але фото не оновлено. ${message}`
          : message,
      });
    } finally {
      operationRef.current = false;
      setBusy(false);
    }
  }

  const initial = [values.firstName, values.lastName]
    .map((name) => name.trim().charAt(0).toLocaleUpperCase('uk-UA'))
    .join('') || (user.email || 'U').charAt(0).toLocaleUpperCase('uk-UA');

  return (
    <form ref={formRef} className="profile-edit-form" onSubmit={save} noValidate aria-busy={busy}>
      <div className="profile-edit-avatar">
        <div className="profile-avatar-preview" role="img" aria-label="Попередній перегляд аватара">
          <UserAvatar
            className="profile-avatar-preview__image"
            initial={initial}
            src={preview || imageUrl(user.avatarUrl)}
            onError={preview ? () => setAvatarError('Не вдалося відкрити фото. Виберіть інше зображення.') : undefined}
          />
        </div>
        <div className="profile-avatar-controls">
          <label htmlFor="profile-avatar">Фото профілю</label>
          <input
            id="profile-avatar" ref={fileRef} type="file" hidden
            accept="image/jpeg,image/png,image/webp" onChange={chooseAvatar}
            disabled={busy} aria-describedby={avatarError ? 'profile-avatar-error' : 'profile-avatar-note'}
          />
          <div className="profile-avatar-actions">
            <button type="button" className="profile-avatar-upload" disabled={busy}
              onClick={() => fileRef.current?.click()}
              aria-describedby={avatarError ? 'profile-avatar-error' : 'profile-avatar-note'}>
              Змінити фото
            </button>
            {(avatar || avatarError) && (
              <button type="button" className="profile-cancel-btn" disabled={busy} onClick={clearAvatarSelection}>
                Скасувати вибір
              </button>
            )}
          </div>
          <small id="profile-avatar-note">JPG, PNG або WebP, до 2 МБ</small>
          {avatar && !avatarError && <small className="profile-avatar-filename">{avatar.name} · Не збережено</small>}
          {avatarError && <p className="profile-field-error" id="profile-avatar-error" role="alert">{avatarError}</p>}
        </div>
      </div>

      <div className="profile-field">
        <label htmlFor="profile-first-name">Ім’я</label>
        <input
          id="profile-first-name" name="firstName" type="text" autoComplete="given-name"
          value={values.firstName} onChange={changeField} required maxLength={100}
          aria-invalid={Boolean(fieldErrors.firstName)} aria-describedby={fieldErrors.firstName ? 'profile-first-error' : undefined}
          disabled={busy}
        />
        {fieldErrors.firstName && <p className="profile-field-error" id="profile-first-error" role="alert">{fieldErrors.firstName}</p>}
      </div>

      <div className="profile-field">
        <label htmlFor="profile-last-name">Прізвище</label>
        <input
          id="profile-last-name" name="lastName" type="text" autoComplete="family-name"
          value={values.lastName} onChange={changeField} required maxLength={100}
          aria-invalid={Boolean(fieldErrors.lastName)} aria-describedby={fieldErrors.lastName ? 'profile-last-error' : undefined}
          disabled={busy}
        />
        {fieldErrors.lastName && <p className="profile-field-error" id="profile-last-error" role="alert">{fieldErrors.lastName}</p>}
      </div>

      <div className="profile-field profile-field--full">
        <label htmlFor="profile-phone">Номер телефону <span>· необов’язково</span></label>
        <input
          id="profile-phone" name="phoneNumber" type="tel" autoComplete="tel"
          value={values.phoneNumber} onChange={changeField} maxLength={32} placeholder="+380"
          aria-invalid={Boolean(fieldErrors.phoneNumber)} aria-describedby={fieldErrors.phoneNumber ? 'profile-phone-error' : undefined}
          disabled={busy}
        />
        {fieldErrors.phoneNumber && <p className="profile-field-error" id="profile-phone-error" role="alert">{fieldErrors.phoneNumber}</p>}
      </div>

      <div className="profile-field">
        <label htmlFor="profile-email">Email</label>
        <div className="profile-field__lock-wrap">
          <input id="profile-email" type="email" value={user.email || ''} readOnly aria-describedby="profile-email-note" />
          <svg className="profile-field__lock-icon" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <rect x="4" y="11" width="16" height="10" rx="2" />
            <path d="M8 11V7a4 4 0 0 1 8 0v4" />
          </svg>
        </div>
        <small id="profile-email-note" className="profile-field__sr-hint">Не редагується</small>
      </div>

      <div className="profile-field">
        <label htmlFor="profile-role">Роль</label>
        <div className="profile-field__lock-wrap">
          <input id="profile-role" type="text" value={ROLE_LABELS[user.role] || user.role || '—'} readOnly aria-describedby="profile-role-note" />
          <svg className="profile-field__lock-icon" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <rect x="4" y="11" width="16" height="10" rx="2" />
            <path d="M8 11V7a4 4 0 0 1 8 0v4" />
          </svg>
        </div>
        <small id="profile-role-note" className="profile-field__sr-hint">Не редагується</small>
      </div>

      {notice && (
        <div className={`profile-notice profile-notice--${notice.type}`} role={notice.type === 'error' ? 'alert' : 'status'}>
          <strong>{notice.text}</strong>
          {notice.type === 'error' && <p>Перевірте дані або з’єднання та спробуйте ще раз.</p>}
        </div>
      )}

      <div className="profile-edit-actions">
        <button type="button" className="profile-cancel-btn" disabled={busy || !dirty} onClick={cancel}>
          Скасувати
        </button>
        <button type="submit" className="profile-save-btn" disabled={busy || !dirty}>
          {busy ? 'Збереження…' : 'Зберегти зміни'}
        </button>
      </div>
    </form>
  );
}

export default ProfileEditor;
