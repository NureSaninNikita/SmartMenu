// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Dishes from './Dishes';
import searchService from '../../services/searchService';

vi.mock('../../services/restaurantsService', () => ({
  default: { getRestaurants: vi.fn(async () => [{ id: 1, name: 'Basilico' }]) },
  isRestaurantOpenNow: () => true,
}));

vi.mock('../../services/searchService', () => ({
  default: {
    getAllIngredients: vi.fn(async () => [{ id: 5, name: 'Гриби' }]),
    getFilters: vi.fn(async () => ({ categories: [{ name: 'Паста' }, { name: 'Десерти' }] })),
    getCatalogDishes: vi.fn(),
  },
}));

function LocationProbe() {
  return <output data-testid="location">{useLocation().search}</output>;
}

function renderCatalog(search = '') {
  render(
    <MemoryRouter initialEntries={[`/dishes${search}`]}>
      <Dishes />
      <LocationProbe />
    </MemoryRouter>
  );
}

function params() {
  return new URLSearchParams(screen.getByTestId('location').textContent);
}

beforeEach(() => {
  localStorage.clear();
  searchService.getCatalogDishes.mockResolvedValue([
    { id: 1, restaurantId: 1, title: 'Паста з грибами', category: 'Паста', price: 200, status: 'Available' },
    { id: 2, restaurantId: 1, title: 'Чізкейк', category: 'Десерти', price: 150, status: 'Available' },
    { id: 3, restaurantId: 1, title: 'Борщ', category: 'Супи', price: 100, status: 'Available' },
  ]);
});

afterEach(cleanup);

describe('Selected dish filters', () => {
  it('keeps chips, checkboxes and results in sync when removing one of two categories', async () => {
    renderCatalog();
    expect(screen.queryByRole('region', { name: 'Вибрані фільтри' })).not.toBeInTheDocument();
    fireEvent.click(await screen.findByLabelText('Паста'));
    fireEvent.click(screen.getByLabelText('Десерти'));
    const bar = screen.getByRole('region', { name: 'Вибрані фільтри' });
    expect(within(bar).getByRole('status')).toHaveTextContent('Активних: 2');
    await waitFor(() => expect(screen.getByText('2 результатів')).toBeInTheDocument());
    fireEvent.click(within(bar).getByRole('button', { name: 'Прибрати фільтр: Тип: Паста' }));
    expect(screen.getByLabelText('Паста')).not.toBeChecked();
    expect(screen.getByLabelText('Десерти')).toBeChecked();
    expect(params().getAll('category')).toEqual(['Десерти']);
    expect(screen.getByText('1 результатів')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Десерти'));
    expect(screen.queryByRole('region', { name: 'Вибрані фільтри' })).not.toBeInTheDocument();
  });

  it('restores URL filters and removes both price bounds as a single condition', async () => {
    renderCatalog('?category=Паста&minPrice=100&maxPrice=300&restaurantId=1&ingredientIds=5');
    await screen.findByRole('button', { name: 'Прибрати фільтр: Інгредієнт: Гриби' });
    expect(screen.getByRole('button', { name: 'Прибрати фільтр: Ресторан: Basilico' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Прибрати фільтр: Ціна: 100–300 ₴' }));
    expect(screen.getByLabelText('Мінімальна ціна')).toHaveValue(null);
    expect(screen.getByLabelText('Максимальна ціна')).toHaveValue(null);
    expect(params().has('minPrice')).toBe(false);
    expect(params().has('maxPrice')).toBe(false);
    expect(screen.getByLabelText('Паста')).toBeChecked();
    expect(screen.getByLabelText('Гриби')).toBeChecked();
  });

  it('clears all filter groups but preserves query, sorting, view and saved preferences', async () => {
    localStorage.setItem('smartmenu:user-preferences:v1', JSON.stringify({ blacklistIngredients: ['Горіхи'] }));
    const saved = localStorage.getItem('smartmenu:user-preferences:v1');
    renderCatalog('?query=паста&sort=price_desc&view=list&category=Паста&cuisine=Італійська&diet=vegan&minRating=4&distance=5&restaurantId=1&ingredientIds=5&minPrice=100&maxPrice=300&openNow=true&availableOnly=true');
    await screen.findByLabelText('Паста');
    fireEvent.click(screen.getByLabelText('Враховувати обране', { exact: false }));
    fireEvent.click(screen.getByRole('button', { name: 'Скинути всі' }));
    expect(Object.fromEntries(params())).toEqual({ query: 'паста', sort: 'price_desc', view: 'list' });
    expect(screen.getByLabelText('Пошук страв')).toHaveValue('паста');
    expect(screen.getByLabelText('Сортування страв')).toHaveValue('price_desc');
    expect(screen.getByLabelText('Враховувати обране', { exact: false })).not.toBeChecked();
    expect(localStorage.getItem('smartmenu:user-preferences:v1')).toBe(saved);
    expect(screen.queryByRole('region', { name: 'Вибрані фільтри' })).not.toBeInTheDocument();
  });

  it('keeps the controls available for empty results and request errors', async () => {
    searchService.getCatalogDishes.mockResolvedValueOnce([]);
    renderCatalog('?category=Паста&distance=3');
    await screen.findByText('За цими параметрами страв не знайдено');
    fireEvent.click(screen.getByRole('button', { name: 'Прибрати фільтр: Відстань: до 3 км' }));
    expect(params().has('distance')).toBe(false);
    cleanup();
    searchService.getCatalogDishes.mockRejectedValueOnce(new Error('offline'));
    renderCatalog('?category=Паста');
    await screen.findByRole('alert');
    fireEvent.click(screen.getByRole('button', { name: 'Скинути всі' }));
    expect(params().has('category')).toBe(false);
  });
});
