// @vitest-environment jsdom
import { useEffect, useState } from 'react';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import Profile from './Profile';
import Header from '../../components/Header/Header';
import api from '../../api/axios';
import { AUTH_CHANGE_EVENT, clearSession, readSession, saveSession } from '../../services/authSession';

const user = {
  id: 7, firstName: 'Олена', lastName: 'Коваль', email: 'qa@example.test',
  phoneNumber: '+380501234567', role: 'RegisteredUser', avatarUrl: null,
};
const session = { token: 'test-token', expiresAt: '2099-01-01T00:00:00Z', user };
let adapter;
let defaultAdapter;

function ProfileHarness() {
  const [current, setCurrent] = useState(readSession);
  useEffect(() => {
    const update = () => setCurrent(readSession());
    window.addEventListener(AUTH_CHANGE_EVENT, update);
    return () => window.removeEventListener(AUTH_CHANGE_EVENT, update);
  }, []);
  return current && (
    <MemoryRouter initialEntries={['/profile']}>
      <Header session={current} onLogout={clearSession} />
      <Profile session={current} onLogout={clearSession} />
    </MemoryRouter>
  );
}

function field(name) {
  return screen.getByLabelText(name);
}

function update(name, value) {
  fireEvent.change(field(name), { target: { value } });
}

function selectAvatar(file) {
  fireEvent.change(field('Фото профілю'), { target: { files: [file] } });
}

function save() {
  fireEvent.click(screen.getByRole('button', { name: 'Зберегти зміни' }));
}

function cancel() {
  fireEvent.click(screen.getByRole('button', { name: 'Скасувати', exact: true }));
}

function png() {
  return new File(['png'], 'photo.png', { type: 'image/png' });
}

function success(config, data) {
  return { data, status: 200, statusText: 'OK', headers: {}, config };
}

function fail(config, status, data) {
  return Promise.reject(Object.assign(new Error('request failed'), {
    config, response: { status, data, config },
  }));
}

describe('Personal data web form', () => {
  beforeEach(() => {
    saveSession(session);
    localStorage.clear();
    defaultAdapter = api.defaults.adapter;
    adapter = vi.fn(async (config) => {
      if (config.url === '/auth/me' && config.method === 'patch') {
        return success(config, { ...readSession().user, ...JSON.parse(config.data) });
      }
      if (config.url === '/auth/me/avatar' && config.method === 'put') {
        return success(config, { ...readSession().user, avatarUrl: '/media/avatars/7/new.png' });
      }
      throw new Error('Unexpected request');
    });
    api.defaults.adapter = adapter;
    vi.stubGlobal('URL', class extends URL {
      static createObjectURL = vi.fn(() => 'blob:preview');
      static revokeObjectURL = vi.fn();
    });
  });

  afterEach(() => {
    cleanup();
    clearSession();
    api.defaults.adapter = defaultAdapter;
    vi.unstubAllGlobals();
  });

  it('shows current profile, locked role and email, and disables save for unchanged values', () => {
    render(<ProfileHarness />);
    expect(field('Ім’я')).toHaveValue('Олена');
    expect(field('Прізвище')).toHaveValue('Коваль');
    expect(field('Номер телефону · необов’язково')).toHaveValue(user.phoneNumber);
    expect(field('Email')).toHaveAttribute('readonly');
    expect(field('Роль')).toHaveValue('Зареєстрований користувач');
    expect(field('Роль')).toHaveAttribute('readonly');
    expect(screen.getByRole('button', { name: 'Зберегти зміни' })).toBeDisabled();
    expect(adapter).not.toHaveBeenCalled();
  });

  it('shows three field errors and sends nothing until corrected', () => {
    render(<ProfileHarness />);
    update('Ім’я', '   ');
    update('Прізвище', '');
    update('Номер телефону · необов’язково', '+38012');
    save();
    expect(field('Ім’я')).toHaveAttribute('aria-invalid', 'true');
    expect(field('Прізвище')).toHaveAttribute('aria-invalid', 'true');
    expect(field('Номер телефону · необов’язково')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('Вкажіть ім’я.')).toBeInTheDocument();
    expect(screen.getByText('Вкажіть прізвище.')).toBeInTheDocument();
    expect(field('Ім’я')).toHaveFocus();
    expect(adapter).not.toHaveBeenCalled();
    update('Ім’я', 'Анна');
    expect(field('Ім’я')).toHaveAttribute('aria-invalid', 'false');
    expect(field('Прізвище')).toHaveAttribute('aria-invalid', 'true');
    update('Номер телефону · необов’язково', '');
    expect(field('Номер телефону · необов’язково')).toHaveAttribute('aria-invalid', 'false');
  });

  it('normalizes names and phone, sends only editable fields and updates name throughout profile', async () => {
    render(<ProfileHarness />);
    update('Ім’я', ' Анна ');
    update('Прізвище', ' О’Коннор ');
    update('Номер телефону · необов’язково', '+380 (50) 123-45-67');
    save();
    expect(await screen.findByText('Зміни успішно збережено.')).toBeInTheDocument();
    expect(adapter).toHaveBeenCalledTimes(1);
    const config = adapter.mock.calls[0][0];
    expect(config.url).toBe('/auth/me');
    expect(config.method).toBe('patch');
    expect(JSON.parse(config.data)).toEqual({
      firstName: 'Анна', lastName: 'О’Коннор', phoneNumber: '+380501234567',
    });
    expect(field('Ім’я')).toHaveValue('Анна');
    expect(screen.getByRole('heading', { name: 'Вітаємо, Анна' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Особистий кабінет: Анна' })).toBeInTheDocument();
  });

  it('allows an empty optional phone and saves null', async () => {
    render(<ProfileHarness />);
    update('Номер телефону · необов’язково', '');
    save();
    await screen.findByText('Зміни успішно збережено.');
    expect(JSON.parse(adapter.mock.calls[0][0].data).phoneNumber).toBeNull();
  });

  it('shows distinct format and size errors, and rejects empty files locally', () => {
    render(<ProfileHarness />);
    selectAvatar(new File(['x'], 'bad.txt', { type: 'text/plain' }));
    expect(screen.getByText('Виберіть фото у форматі JPG, PNG або WebP.')).toBeInTheDocument();
    selectAvatar(new File([new Uint8Array(2 * 1024 * 1024 + 1)], 'big.png', { type: 'image/png' }));
    expect(screen.getByText('Розмір фото не повинен перевищувати 2 МБ.')).toBeInTheDocument();
    selectAvatar(new File([], 'empty.webp', { type: 'image/webp' }));
    expect(screen.getByText('Файл порожній. Виберіть інше фото.')).toBeInTheDocument();
    save();
    expect(adapter).not.toHaveBeenCalled();
  });

  it('previews only locally and updates all avatars after save, without a redundant PATCH', async () => {
    render(<ProfileHarness />);
    const file = png();
    selectAvatar(file);
    expect(screen.getByRole('img', { name: 'Попередній перегляд аватара' }).querySelector('img')).toHaveAttribute('src', 'blob:preview');
    expect(adapter).not.toHaveBeenCalled();
    expect(document.querySelector('.header__avatar img')).toBeNull();
    save();
    await screen.findByText('Зміни успішно збережено.');
    expect(adapter).toHaveBeenCalledTimes(1);
    const config = adapter.mock.calls[0][0];
    expect(config.method).toBe('put');
    expect(config.url).toBe('/auth/me/avatar');
    expect(config.data.get('file').name).toBe(file.name);
    expect(document.querySelector('.header__avatar img').src).toContain('/media/avatars/7/new.png');
    expect(document.querySelector('.profile-sidebar__avatar img').src).toContain('/media/avatars/7/new.png');
    expect(screen.getByRole('img', { name: 'Попередній перегляд аватара' }).querySelector('img').src).toContain('/media/avatars/7/new.png');
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:preview');
  });

  it('accepts a WebP at exactly 2 MB and cancels unsaved changes without requests', () => {
    render(<ProfileHarness />);
    update('Ім’я', 'Анна');
    selectAvatar(new File([new Uint8Array(2 * 1024 * 1024)], 'boundary.webp', { type: 'image/webp' }));
    expect(screen.getByRole('img', { name: 'Попередній перегляд аватара' }).querySelector('img')).toHaveAttribute('src', 'blob:preview');
    cancel();
    expect(field('Ім’я')).toHaveValue(user.firstName);
    expect(screen.getByRole('button', { name: 'Зберегти зміни' })).toBeDisabled();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:preview');
    expect(adapter).not.toHaveBeenCalled();
  });

  it('preserves draft after network error and permits retry', async () => {
    adapter.mockRejectedValueOnce(new Error('offline'));
    render(<ProfileHarness />);
    update('Ім’я', 'Анна');
    selectAvatar(png());
    save();
    expect(await screen.findByText(/Немає з’єднання із сервером/)).toBeInTheDocument();
    expect(field('Ім’я')).toHaveValue('Анна');
    expect(screen.getByRole('img', { name: 'Попередній перегляд аватара' }).querySelector('img')).toHaveAttribute('src', 'blob:preview');
    expect(screen.getByRole('heading', { name: 'Вітаємо, Олена' })).toBeInTheDocument();
    expect(adapter).toHaveBeenCalledTimes(1);
    save();
    expect(await screen.findByText('Зміни успішно збережено.')).toBeInTheDocument();
    expect(adapter.mock.calls.map(([config]) => config.method)).toEqual(['patch', 'patch', 'put']);
  });

  it('shows duplicate-phone error next to the field and keeps the draft', async () => {
    adapter.mockImplementationOnce((config) => fail(config, 409, { title: 'Цей номер телефону вже використовується.' }));
    render(<ProfileHarness />);
    update('Номер телефону · необов’язково', '+380500000001');
    save();
    await waitFor(() => expect(field('Номер телефону · необов’язково')).toHaveAttribute('aria-invalid', 'true'));
    expect(field('Номер телефону · необов’язково')).toHaveValue('+380500000001');
    expect(adapter).toHaveBeenCalledTimes(1);
  });

  it('keeps avatar for retry when profile save succeeds but avatar upload fails', async () => {
    const normal = adapter.getMockImplementation();
    adapter.mockImplementationOnce(normal).mockImplementationOnce((config) => fail(config, 503, { title: 'Сховище аватарів наразі недоступне.' }));
    render(<ProfileHarness />);
    update('Ім’я', 'Анна');
    selectAvatar(png());
    save();
    expect(await screen.findByText(/Особисті дані збережено, але фото не оновлено/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Вітаємо, Анна' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Попередній перегляд аватара' }).querySelector('img')).toHaveAttribute('src', 'blob:preview');
    save();
    await screen.findByText('Зміни успішно збережено.');
    expect(adapter.mock.calls.map(([config]) => config.method)).toEqual(['patch', 'put', 'put']);
  });
});
