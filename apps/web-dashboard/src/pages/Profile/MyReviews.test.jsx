// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import MyReviews from './MyReviews';
import profileReviewsService from '../../services/profileReviewsService';
import reviewService from '../../services/reviewService';
import dishRatingService from '../../services/dishRatingService';

vi.mock('../../services/profileReviewsService');
vi.mock('../../services/reviewService');
vi.mock('../../services/dishRatingService');

const first = {
  id: 1, dishId: 21, restaurantId: null, targetName: 'Котлета по-київськи',
  text: 'Перший відгук', rating: 5, status: 'Published', isArchived: false,
  createdAt: '2026-12-17T12:00:00Z', editedAt: null,
  targetUrl: '/restaurants/4/dishes/21',
};
const archived = {
  ...first, id: 2, dishId: 22, targetName: 'Качка', isArchived: true,
  text: 'Другий відгук', rating: 4, targetUrl: null,
};
const restaurant = {
  ...first, id: 3, dishId: null, restaurantId: 4, targetName: 'Заклад',
  text: 'Третій відгук', rating: null, targetUrl: '/restaurants/4?tab=reviews',
};
const pageResult = (items, page = 1, total = items.length) => ({
  page, pageSize: 2, total, items,
});

function openHistory() {
  return render(<MemoryRouter><MyReviews /></MemoryRouter>);
}

async function openDialog(action, title) {
  fireEvent.click(await screen.findByRole('button', { name: `${action} відгук: ${title}` }));
  return screen.findByRole('dialog');
}

describe('Personal review history', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    if (!HTMLDialogElement.prototype.showModal) {
      HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
      HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
    }
    profileReviewsService.getMyReviewHistory.mockResolvedValue(pageResult([first, archived]));
  });
  afterEach(cleanup);

  it('loads the server page and disables navigation at the boundaries', async () => {
    profileReviewsService.getMyReviewHistory
      .mockResolvedValueOnce(pageResult([first, archived], 1, 3))
      .mockResolvedValueOnce(pageResult([restaurant], 2, 3))
      .mockResolvedValueOnce(pageResult([first, archived], 1, 3));
    openHistory();

    expect(await screen.findByText('Усього: 3')).toBeInTheDocument();
    expect(profileReviewsService.getMyReviewHistory).toHaveBeenCalledWith({
      page: 1, pageSize: 2, signal: expect.any(AbortSignal),
    });
    expect(screen.getByRole('button', { name: 'Попередня' })).toBeDisabled();
    expect(screen.getByRole('link', { name: first.targetName })).toHaveAttribute('href', first.targetUrl);
    expect(screen.getByText('Страву архівовано')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Відкрити в меню' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Наступна' }));
    expect(await screen.findByText('Сторінка 2 з 2')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Наступна' })).toBeDisabled();
    expect(screen.getByRole('link', { name: 'Заклад' })).toBeInTheDocument();
    expect(screen.queryByText(first.text)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Попередня' }));
    expect(await screen.findByText('Сторінка 1 з 2')).toBeInTheDocument();
  });

  it('shows a real empty state', async () => {
    profileReviewsService.getMyReviewHistory.mockResolvedValue(pageResult([]));
    openHistory();
    expect(await screen.findByText('Ви ще не залишили відгуків.')).toBeInTheDocument();
    expect(screen.getByText('Усього: 0')).toBeInTheDocument();
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });

  it('shows a load error and retries the same page', async () => {
    profileReviewsService.getMyReviewHistory.mockRejectedValueOnce(new Error('offline'));
    openHistory();
    expect(await screen.findByRole('alert')).toHaveTextContent('Не вдалося завантажити відгуки.');
    expect(screen.queryByText('Ви ще не залишили відгуків.')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Повторити спробу' }));
    expect(await screen.findByText(first.text)).toBeInTheDocument();
    expect(profileReviewsService.getMyReviewHistory).toHaveBeenCalledTimes(2);
  });

  it('updates the text and integer rating using the existing endpoints', async () => {
    reviewService.updateReview.mockResolvedValue({ id: 1, text: 'Новий текст', editedAt: '2026-12-20T12:00:00Z' });
    dishRatingService.setMine.mockResolvedValue({ value: 3 });
    openHistory();
    const dialog = await openDialog('Редагувати', first.targetName);

    fireEvent.change(within(dialog).getByLabelText('Текст відгуку'), { target: { value: 'Новий текст' } });
    fireEvent.change(within(dialog).getByLabelText('Оцінка від 1 до 5'), { target: { value: '3' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Зберегти відгук' }));
    expect(await screen.findByText('Відгук оновлено.')).toBeInTheDocument();
    expect(reviewService.updateReview).toHaveBeenCalledWith(1, 'Новий текст');
    expect(dishRatingService.setMine).toHaveBeenCalledWith(21, 3);
    expect(screen.getByText('Новий текст')).toBeInTheDocument();
    expect(screen.getByLabelText('Оцінка: 3 з 5')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('rejects a decimal rating and blank text without calling API', async () => {
    openHistory();
    const dialog = await openDialog('Редагувати', first.targetName);
    const text = within(dialog).getByLabelText('Текст відгуку');
    const rating = within(dialog).getByLabelText('Оцінка від 1 до 5');
    const save = within(dialog).getByRole('button', { name: 'Зберегти відгук' });

    fireEvent.change(text, { target: { value: '  ' } });
    fireEvent.click(save);
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Вкажіть текст відгуку.');
    fireEvent.change(text, { target: { value: 'Текст' } });
    fireEvent.change(rating, { target: { value: '4.8' } });
    fireEvent.click(save);
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Вкажіть цілу оцінку');
    expect(reviewService.updateReview).not.toHaveBeenCalled();
    expect(dishRatingService.setMine).not.toHaveBeenCalled();
  });

  it('preserves the text after a failed edit', async () => {
    reviewService.updateReview.mockRejectedValue(new Error('offline'));
    openHistory();
    const dialog = await openDialog('Редагувати', first.targetName);
    const text = within(dialog).getByLabelText('Текст відгуку');
    fireEvent.change(text, { target: { value: 'Не втрачати' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Зберегти відгук' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Не вдалося зберегти');
    expect(text).toHaveValue('Не втрачати');
    expect(screen.getByText(first.text)).toBeInTheDocument();
  });

  it('reports partial saves and retries only the failed rating', async () => {
    reviewService.updateReview.mockResolvedValue({ id: 1, text: 'Оновлено', editedAt: '2026-12-20T12:00:00Z' });
    dishRatingService.setMine.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ value: 4 });
    openHistory();
    const dialog = await openDialog('Редагувати', first.targetName);
    fireEvent.change(within(dialog).getByLabelText('Текст відгуку'), { target: { value: 'Оновлено' } });
    fireEvent.change(within(dialog).getByLabelText('Оцінка від 1 до 5'), { target: { value: '4' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Зберегти відгук' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Частину змін збережено');
    expect(within(dialog).getByLabelText('Текст відгуку')).toHaveValue('Оновлено');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Зберегти відгук' }));
    expect(await screen.findByText('Відгук оновлено.')).toBeInTheDocument();
    expect(reviewService.updateReview).toHaveBeenCalledTimes(1);
    expect(dishRatingService.setMine).toHaveBeenCalledTimes(2);
  });

  it('allows editing archived review text without changing its rating', async () => {
    reviewService.updateReview.mockResolvedValue({ id: 2, text: 'Архівний текст', editedAt: '2026-12-20T12:00:00Z' });
    openHistory();
    const dialog = await openDialog('Редагувати', archived.targetName);
    expect(within(dialog).getByLabelText('Оцінка від 1 до 5')).toBeDisabled();
    fireEvent.change(within(dialog).getByLabelText('Текст відгуку'), { target: { value: 'Архівний текст' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Зберегти відгук' }));
    expect(await screen.findByText('Відгук оновлено.')).toBeInTheDocument();
    expect(screen.getByText('Архівний текст')).toBeInTheDocument();
    expect(dishRatingService.setMine).not.toHaveBeenCalled();
  });

  it('cancels deletion without calling the API and reports delete failures', async () => {
    reviewService.deleteReview.mockRejectedValueOnce(new Error('offline'));
    openHistory();
    let dialog = await openDialog('Видалити', first.targetName);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Скасувати' }));
    expect(reviewService.deleteReview).not.toHaveBeenCalled();

    dialog = await openDialog('Видалити', first.targetName);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Видалити відгук' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Не вдалося видалити відгук');
    expect(screen.getByText(first.text)).toBeInTheDocument();
  });

  it('returns to the last available page after deleting its last review', async () => {
    profileReviewsService.getMyReviewHistory
      .mockResolvedValueOnce(pageResult([first, archived], 1, 3))
      .mockResolvedValueOnce(pageResult([restaurant], 2, 3))
      .mockResolvedValueOnce(pageResult([], 2, 2))
      .mockResolvedValueOnce(pageResult([first, archived], 1, 2));
    reviewService.deleteReview.mockResolvedValue(undefined);
    openHistory();
    fireEvent.click(await screen.findByRole('button', { name: 'Наступна' }));
    const dialog = await openDialog('Видалити', restaurant.targetName);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Видалити відгук' }));

    expect(await screen.findByText(first.text)).toBeInTheDocument();
    expect(screen.getByText('Усього: 2')).toBeInTheDocument();
    expect(screen.getByText('Відгук видалено.')).toBeInTheDocument();
    expect(reviewService.deleteReview).toHaveBeenCalledWith(3);
    expect(dishRatingService.setMine).not.toHaveBeenCalled();
  });

  it('shows empty history after deleting the only review', async () => {
    profileReviewsService.getMyReviewHistory
      .mockResolvedValueOnce(pageResult([first]))
      .mockResolvedValueOnce(pageResult([]));
    reviewService.deleteReview.mockResolvedValue(undefined);
    openHistory();
    const dialog = await openDialog('Видалити', first.targetName);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Видалити відгук' }));
    expect(await screen.findByText('Ви ще не залишили відгуків.')).toBeInTheDocument();
    expect(screen.getByText('Відгук видалено.')).toBeInTheDocument();
    expect(screen.getByText('Усього: 0')).toBeInTheDocument();
  });

  it('cancels the pending history request when leaving the profile', async () => {
    profileReviewsService.getMyReviewHistory.mockReturnValue(new Promise(() => {}));
    const { unmount } = openHistory();
    await waitFor(() => expect(profileReviewsService.getMyReviewHistory).toHaveBeenCalledTimes(1));
    const { signal } = profileReviewsService.getMyReviewHistory.mock.calls[0][0];
    unmount();
    expect(signal.aborted).toBe(true);
  });
});
