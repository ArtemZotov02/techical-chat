import { createSlice } from '@reduxjs/toolkit';
import type { AuthResponseDto, UserDto } from '@contracts';
import { ApiError } from '../../api/http';
import { authApi, type Credentials } from '../../api/authApi';
import { loggedOut } from '../../app/actions';
import { createAppAsyncThunk } from '../../app/hooks';
import { tokenStorage } from '../../lib/tokenStorage';

export type AuthStatus = 'anonymous' | 'restoring' | 'submitting' | 'authenticated';

export interface AuthState {
  token: string | null;
  user: UserDto | null;
  status: AuthStatus;
  error: string | null;
}

/** Lazy initial state: re-read on every store reset, so logout → fresh anonymous state. */
const initialState = (): AuthState => {
  const token = tokenStorage.get();
  return { token, user: null, status: token ? 'restoring' : 'anonymous', error: null };
};

/* Side effects (storage) live in thunks; reducers stay pure. */

export const login = createAppAsyncThunk('auth/login', async (credentials: Credentials): Promise<AuthResponseDto> => {
  const result = await authApi.login(credentials);
  tokenStorage.set(result.accessToken);
  return result;
});

export const register = createAppAsyncThunk(
  'auth/register',
  async (credentials: Credentials): Promise<AuthResponseDto> => {
    const result = await authApi.register(credentials);
    tokenStorage.set(result.accessToken);
    return result;
  },
);

/** Page reload: validate the stored token and load the user. */
export const restoreSession = createAppAsyncThunk('auth/restore', async (_: void, { getState }) => {
  const { token } = getState().auth;
  if (!token) throw new ApiError(401, 'No session');
  try {
    return await authApi.me(token);
  } catch (error) {
    // Only forget the token when the server says it's bad, not when the server is just unreachable.
    if (error instanceof ApiError && error.status === 401) tokenStorage.clear();
    throw error;
  }
});

export const logout = createAppAsyncThunk('auth/logout', (_: void, { dispatch, extra }) => {
  tokenStorage.clear();
  extra.socketClient.disconnect();
  dispatch(loggedOut());
});

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    authErrorCleared(state) {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(restoreSession.fulfilled, (state, { payload }) => {
        state.user = payload;
        state.status = 'authenticated';
      })
      .addCase(restoreSession.rejected, (state, { error }) => {
        state.status = 'anonymous';
        state.user = null;
        state.token = tokenStorage.get();
        state.error = error.message === 'No session' ? null : (error.message ?? null);
      });

    for (const thunk of [login, register]) {
      builder
        .addCase(thunk.pending, (state) => {
          state.status = 'submitting';
          state.error = null;
        })
        .addCase(thunk.fulfilled, (state, { payload }) => {
          state.token = payload.accessToken;
          state.user = payload.user;
          state.status = 'authenticated';
        })
        .addCase(thunk.rejected, (state, { error }) => {
          state.status = 'anonymous';
          state.error = error.message ?? 'Something went wrong';
        });
    }
  },
  selectors: {
    selectAuthStatus: (state) => state.status,
    selectAuthError: (state) => state.error,
    selectToken: (state) => state.token,
    selectMe: (state) => state.user,
    selectMeId: (state) => state.user?.id ?? null,
  },
});

export const { authErrorCleared } = authSlice.actions;
export const { selectAuthStatus, selectAuthError, selectToken, selectMe, selectMeId } = authSlice.selectors;
export const authReducer = authSlice.reducer;
