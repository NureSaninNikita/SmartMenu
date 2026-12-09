// @vitest-environment jsdom
import { act, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import dishesService from '../../services/dishesService';
import searchService from '../../services/searchService';
import Dish from './Dish';

vi.mock('../../services/dishesService', () => ({
  default: { getDishById: vi.fn(), getRecommendations: vi.fn() },
}));
vi.mock('../../services/searchService', () => ({
  default: { searchDishes: vi.fn() },
}));
vi.mock('../../components/DishRating/DishRating', () => ({ default: () => null }));
vi.mock('../../components/Feedback/DishReviewForm', () => ({ default: () => null }));

it('hides recommendations from the previous account while the next account loads', async () => {
  dishesService.getDishById.mockResolvedValue({
    id: 1,
    restaurantId: 1,
    restaurantName: 'Ресторан',
    title: 'Страва',
    reviews: [],
  });
  searchService.searchDishes.mockResolvedValue({ items: [] });

  let resolveSecondAccount;
  dishesService.getRecommendations
    .mockResolvedValueOnce({
      kind: 'Personal',
      userRatingCount: 2,
      items: [{ id: 2, restaurantId: 1, title: 'Перша добірка' }],
    })
    .mockImplementationOnce(() => new Promise((resolve) => {
      resolveSecondAccount = resolve;
    }));

  const page = (token) => (
    <MemoryRouter initialEntries={['/restaurants/1/dishes/1']}>
      <Routes>
        <Route
          path="/restaurants/:restaurantId/dishes/:dishId"
          element={<Dish session={{ token, user: { id: token } }} />}
        />
      </Routes>
    </MemoryRouter>
  );

  const { rerender } = render(page('first-account'));
  expect(await screen.findByText('Перша добірка')).toBeInTheDocument();

  rerender(page('second-account'));
  expect(screen.queryByText('Перша добірка')).not.toBeInTheDocument();

  await act(async () => {
    resolveSecondAccount({
      kind: 'Personal',
      userRatingCount: 3,
      items: [{ id: 3, restaurantId: 1, title: 'Друга добірка' }],
    });
  });
  expect(screen.getByText('Друга добірка')).toBeInTheDocument();
});
