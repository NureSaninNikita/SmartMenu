import { beforeEach, describe, expect, it, vi } from 'vitest';
import api from '../api/axios';
import profileReviewsService from './profileReviewsService';

vi.mock('../api/axios', () => ({ default: { get: vi.fn() } }));

describe('profile review history service', () => {
  beforeEach(() => vi.resetAllMocks());

  it('requests only one page, preserves archived names, and resolves active links', async () => {
    const signal = new AbortController().signal;
    const items = [
      { id: 1, dishId: 21, targetName: 'Страва', isArchived: false },
      { id: 2, dishId: 22, targetName: 'Архівна страва', isArchived: true },
    ];
    api.get.mockResolvedValueOnce({ data: { page: 2, pageSize: 2, total: 5, items } })
      .mockResolvedValueOnce({ data: { restaurantId: 4 } });
    const result = await profileReviewsService.getMyReviewHistory({ page: 2, pageSize: 2, signal });
    expect(api.get.mock.calls).toEqual([
      ['/reviews/mine/history', { params: { page: 2, pageSize: 2 }, signal }],
      ['/dishes/21', { signal }],
    ]);
    expect(result.items).toEqual([
      { ...items[0], targetUrl: '/restaurants/4/dishes/21' },
      { ...items[1], targetUrl: null },
    ]);
    expect(result.total).toBe(5);
  });

  it('retains history and avoids broken links on a failed target request', async () => {
    const items = [
      { id: 1, restaurantId: 4, targetName: 'Заклад' },
      { id: 2, restaurantId: 4, targetName: 'Заклад' },
    ];
    api.get.mockResolvedValueOnce({ data: { page: 1, pageSize: 2, total: 2, items } })
      .mockRejectedValueOnce({ response: { status: 404 } });
    const result = await profileReviewsService.getMyReviewHistory({ page: 1, pageSize: 2 });
    expect(api.get).toHaveBeenCalledTimes(2);
    expect(result.items).toEqual(items.map((item) => ({ ...item, targetUrl: null })));
  });

  it('does not turn a failed history request into an empty list', async () => {
    const failure = new Error('offline');
    api.get.mockRejectedValueOnce(failure);
    await expect(profileReviewsService.getMyReviewHistory({ page: 1, pageSize: 2 })).rejects.toBe(failure);
  });
});
