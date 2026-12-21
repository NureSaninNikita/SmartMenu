function roleDestination(role) {
  if (role === 'SystemAdmin') return '/admin';
  if (role === 'RestaurantAdmin') return '/restaurant-admin';

  return '/profile';
}

function isSection(pathname, section) {
  return pathname === section || pathname.startsWith(`${section}/`);
}

export function loginDestination(user, from) {
  const fallback = roleDestination(user.role);
  const pathname = from?.pathname;

  if (
    typeof pathname !== 'string' ||
    !pathname.startsWith('/') ||
    pathname.startsWith('//') ||
    pathname.includes('\\') ||
    isSection(pathname, '/login') ||
    isSection(pathname, '/register')
  ) {
    return fallback;
  }

  if (
    isSection(pathname, '/admin') &&
    user.role !== 'SystemAdmin'
  ) {
    return fallback;
  }

  if (
    isSection(pathname, '/restaurant-admin') &&
    user.role !== 'RestaurantAdmin'
  ) {
    return fallback;
  }

  return {
    pathname,
    search:
      typeof from.search === 'string' && from.search.startsWith('?')
        ? from.search
        : '',
    hash:
      typeof from.hash === 'string' && from.hash.startsWith('#')
        ? from.hash
        : '',
  };
}