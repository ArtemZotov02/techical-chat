import type { AuthResponseDto, UserDto } from '@contracts';
import { apiRequest } from './http';

export interface Credentials {
  username: string;
  password: string;
}

export const authApi = {
  register: (body: Credentials) => apiRequest<AuthResponseDto>('/auth/register', { method: 'POST', body }),
  login: (body: Credentials) => apiRequest<AuthResponseDto>('/auth/login', { method: 'POST', body }),
  me: (token: string) => apiRequest<UserDto>('/auth/me', { token }),
};
