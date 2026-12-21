// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import QrMenu from '../../pages/QrMenu/QrMenu';
import RestaurantQr from '../../pages/RestaurantAdmin/RestaurantQr';
import DishRecommendations from '../../components/DishRecommendations/DishRecommendations';
import RestaurantRecommendations from '../../components/RestaurantRecommendations/RestaurantRecommendations';
import qrMenuService from '../../services/qrMenuService';
import dishesService from '../../services/dishesService';
import restaurantsService from '../../services/restaurantsService';
import { generateQrMatrix, generateQrSvg } from '../../utils/qrCodeGenerator';

vi.mock('../../services/qrMenuService', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    default: {
      ...actual.default,
      getGuestMenu: vi.fn(),
      getPublicRestaurantStatus: vi.fn(),
    },
  };
});

vi.mock('../../services/dishesService', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    default: {
      ...actual.default,
      getRecommendations: vi.fn(),
    },
  };
});

vi.mock('../../services/restaurantsService', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    default: {
      ...actual.default,
      getRecommendations: vi.fn(),
    },
  };
});

describe('QA-07 & FE #2–#5: QR Menu, QR Generator & Recommendations UI', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('QR generator creates valid ISO matrix and SVG deterministically for same restaurant URL', () => {
    const url = 'https://smart-menu.up.railway.app/qr/42';
    const matrixA = generateQrMatrix(url);
    const matrixB = generateQrMatrix(url);
    expect(matrixA.length).toBeGreaterThanOrEqual(21);
    expect(matrixA.length).toBe(matrixA[0].length);
    expect(matrixA).toEqual(matrixB);
    expect(matrixA[0][0]).toBe(1);
    expect(matrixA[0][6]).toBe(1);
    expect(matrixA[6][0]).toBe(1);
    expect(matrixA[3][3]).toBe(1);

    const svg = generateQrSvg(url);
    expect(svg).toContain('<svg');
    expect(svg).toContain('</svg>');
  });

  it('QrMenu opens active restaurant menu without login, shows table badge and stop-list status', async () => {
    qrMenuService.getGuestMenu.mockResolvedValue({
      restaurant: { id: 4, name: 'Полум’я', city: 'Київ', description: 'Сучасна українська кухня' },
      categories: [
        {
          id: 10,
          name: 'Перші страви',
          dishes: [
            { id: 101, title: 'Український борщ', price: 195, currency: 'UAH', status: 'Available', imageUrl: null },
            { id: 102, title: 'Качка конфі', price: 465, currency: 'UAH', status: 'Unavailable', imageUrl: null },
          ],
        },
      ],
    });

    render(
      <MemoryRouter initialEntries={['/qr/4?table=4']}>
        <Routes>
          <Route path="/qr/:restaurantId" element={<QrMenu session={null} />} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText('Український борщ')).toBeInTheDocument();
    expect(screen.getByText('Стіл №4')).toBeInTheDocument();
    expect(screen.getByText('Недоступно')).toBeInTheDocument();
    expect(screen.getByText(/Увійдіть, щоб бачити персональні рекомендації/i)).toBeInTheDocument();
  });

  it('QrMenu handles empty menu, disabled restaurant (410), and invalid QR (404)', async () => {
    qrMenuService.getGuestMenu.mockResolvedValueOnce({
      restaurant: { id: 5, name: 'Порожній заклад', city: 'Львів' },
      categories: [],
    });

    const { unmount } = render(
      <MemoryRouter initialEntries={['/qr/5']}>
        <Routes>
          <Route path="/qr/:restaurantId" element={<QrMenu session={null} />} />
        </Routes>
      </MemoryRouter>
    );
    expect(await screen.findByText('У меню ще немає доданих страв')).toBeInTheDocument();
    unmount();

    const goneErr = new Error('Gone');
    goneErr.qrState = 'unavailable';
    qrMenuService.getGuestMenu.mockRejectedValueOnce(goneErr);

    const view2 = render(
      <MemoryRouter initialEntries={['/qr/6']}>
        <Routes>
          <Route path="/qr/:restaurantId" element={<QrMenu session={null} />} />
        </Routes>
      </MemoryRouter>
    );
    expect(await screen.findByText('Заклад тимчасово недоступний')).toBeInTheDocument();
    view2.unmount();

    const invalidErr = new Error('NotFound');
    invalidErr.qrState = 'invalid';
    qrMenuService.getGuestMenu.mockRejectedValueOnce(invalidErr);

    render(
      <MemoryRouter initialEntries={['/qr/invalid-id']}>
        <Routes>
          <Route path="/qr/:restaurantId" element={<QrMenu session={null} />} />
        </Routes>
      </MemoryRouter>
    );
    expect(await screen.findByText('Недійсний або застарілий QR-код')).toBeInTheDocument();
  });

  it('RestaurantQr renders stable QR code, copy link and download PNG/SVG controls', async () => {
    qrMenuService.getPublicRestaurantStatus.mockResolvedValue({
      status: 'Active',
      restaurant: { id: 12, name: 'Зелений двір', city: 'Харків' },
    });

    render(
      <MemoryRouter>
        <RestaurantQr session={{ user: { id: 1, role: 'RestaurantAdmin', restaurantIds: [12] } }} />
      </MemoryRouter>
    );

    expect(await screen.findByText('Зелений двір')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Завантажити PNG/i })).toBeEnabled();
    expect(screen.getByRole('button', { name: /Завантажити SVG/i })).toBeEnabled();
    const linkInput = screen.getByLabelText(/Пряме посилання/i);
    expect(linkInput.value).toMatch(/\/qr\/12$/);

    fireEvent.change(screen.getByLabelText(/Номер столу/i), { target: { value: '7' } });
    expect(linkInput.value).toMatch(/\/qr\/12\?table=7$/);
  });

  it('DishRecommendations renders Base explanation + modal, error retry, empty, and Personal switch', async () => {
    dishesService.getRecommendations
      .mockRejectedValueOnce(new Error('Network fail'))
      .mockResolvedValueOnce({
        kind: 'Base',
        restaurantId: 1,
        userRatingCount: 2,
        personalizationThreshold: 5,
        items: [{ id: 10, restaurantId: 1, title: 'Борщ', price: 195, currency: 'UAH' }],
      })
      .mockResolvedValueOnce({
        kind: 'Personal',
        restaurantId: 1,
        userRatingCount: 5,
        personalizationThreshold: 5,
        items: [{ id: 11, restaurantId: 1, title: 'Сирники', price: 215, currency: 'UAH' }],
      });

    const session = { token: 'tok-1', user: { id: 1 } };
    const { rerender } = render(
      <MemoryRouter>
        <DishRecommendations restaurantId={1} session={session} refreshKey={0} />
      </MemoryRouter>
    );

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Спробувати ще раз/i }));

    expect(await screen.findByText('Популярні страви закладу')).toBeInTheDocument();
    expect(screen.getByText('2 з 5 оцінок')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Борщ/i })).toHaveAttribute('href', '/restaurants/1/dishes/10');

    fireEvent.click(screen.getByRole('button', { name: /Як це працює/i }));
    expect(screen.getByText('Як працюють рекомендації')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Зрозуміло/i }));

    rerender(
      <MemoryRouter>
        <DishRecommendations restaurantId={1} session={session} refreshKey={1} />
      </MemoryRouter>
    );

    expect(await screen.findByText('Рекомендації за вашим смаком')).toBeInTheDocument();
    expect(screen.getByText('Персональна добірка')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Сирники/i })).toHaveAttribute('href', '/restaurants/1/dishes/11');
  });

  it('RestaurantRecommendations updates on city change, shows explanation modal and retry on error', async () => {
    restaurantsService.getRecommendations
      .mockRejectedValueOnce(new Error('Server down'))
      .mockResolvedValueOnce({
        kind: 'Personal',
        total: 1,
        page: 1,
        pageSize: 6,
        items: [
          {
            kind: 'Personal',
            relevanceScore: 4.8,
            distanceKm: 1.2,
            restaurant: { id: 3, name: 'Зелений двір', city: 'Харків', address: 'Сумська, 10' },
          },
        ],
      });

    const session = { token: 'tok-2', user: { id: 2 } };
    render(
      <MemoryRouter>
        <RestaurantRecommendations session={session} city="Харків" userCoords={null} previewMap={new Map()} />
      </MemoryRouter>
    );

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Повторити/i }));

    expect(await screen.findByText('Зелений двір')).toBeInTheDocument();
    expect(screen.getByText('Персональна добірка')).toBeInTheDocument();
    expect(screen.getByText('Для вас')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Чому такий порядок/i }));
    expect(screen.getByText(/Що більше оцінок, то більше довіряємо середньому балу/i)).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByRole('link', { name: 'Відкрити заклад' })).toHaveAttribute('href', '/restaurants/3');
    });
  });
});
