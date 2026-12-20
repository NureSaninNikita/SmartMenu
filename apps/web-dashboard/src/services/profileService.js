import api from '../api/axios';
import { readSession, saveSession } from './authSession';

function requireSession(token) {
  const session = readSession();
  if (!session || session.token !== token) {
    throw Object.assign(new Error('Session changed'), { code: 'ERR_CANCELED' });
  }
  return session;
}

function updateSessionUser(user, token) {
  const session = requireSession(token);
  if (Number(session.user.id) !== Number(user.id)) {
    throw Object.assign(new Error('Session changed'), { code: 'ERR_CANCELED' });
  }
  saveSession({ ...session, user });
  return user;
}

const profileService = {
  async updateProfile(values, token) {
    requireSession(token);
    const { data } = await api.patch('/auth/me', values, { expectedSessionToken: token });
    return updateSessionUser(data, token);
  },

  async uploadAvatar(file, token) {
    requireSession(token);
    const form = new FormData();
    form.append('file', file);
    const { data } = await api.put('/auth/me/avatar', form, { expectedSessionToken: token });
    return updateSessionUser(data, token);
  },
};

export default profileService;
