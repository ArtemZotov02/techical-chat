import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { WsErrorCode } from '../src/contracts';
import { closeAllSockets, connect, registerUser, startApp, uniqueName, type TestApp } from './helpers';

/** openspec/specs/user-auth + realtime-connection */
describe('Auth (HTTP + socket handshake)', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await startApp();
  });
  afterEach(closeAllSockets);
  afterAll(async () => {
    await t.app.close();
  });

  it('registers, then restores the session with /auth/me', async () => {
    const { accessToken, user } = await registerUser(t.app);
    const me = await request(t.app.getHttpServer())
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);
    expect(me.body).toEqual(user);
    expect(me.body).not.toHaveProperty('passwordHash');
  });

  it('rejects a duplicate username case-insensitively with 409', async () => {
    const username = uniqueName('Dup');
    const http = request(t.app.getHttpServer());
    await http.post('/api/auth/register').send({ username, password: 'password123' }).expect(201);
    await request(t.app.getHttpServer())
      .post('/api/auth/register')
      .send({ username: username.toUpperCase(), password: 'password123' })
      .expect(409);
  });

  it('validates input with 400 and field messages', async () => {
    const res = await request(t.app.getHttpServer())
      .post('/api/auth/register')
      .send({ username: 'ab', password: 'short' })
      .expect(400);
    expect((res.body as { message: string[] }).message.join(' ')).toMatch(/username.*password|password.*username/s);
  });

  it('returns the same 401 for wrong password and unknown user', async () => {
    const { user } = await registerUser(t.app);
    const wrong = await request(t.app.getHttpServer())
      .post('/api/auth/login')
      .send({ username: user.username, password: 'not-the-password' })
      .expect(401);
    const unknown = await request(t.app.getHttpServer())
      .post('/api/auth/login')
      .send({ username: uniqueName('nobody'), password: 'whatever123' })
      .expect(401);
    expect(wrong.body.message).toBe(unknown.body.message);
  });

  it('logs in with the right password', async () => {
    const { user } = await registerUser(t.app);
    const res = await request(t.app.getHttpServer())
      .post('/api/auth/login')
      .send({ username: user.username.toUpperCase(), password: 'password123' })
      .expect(200);
    expect(res.body.user).toEqual(user);
  });

  it('refuses a socket without a token', async () => {
    await expect(connect(t.url)).rejects.toThrow(WsErrorCode.Unauthorized);
  });

  it('refuses a socket with a forged token', async () => {
    const forged = new JwtService({ secret: 'some-other-secret-entirely' }).sign({ sub: 'x', username: 'x' });
    await expect(connect(t.url, forged)).rejects.toThrow(WsErrorCode.Unauthorized);
  });

  it('accepts a socket with a valid token', async () => {
    const { accessToken } = await registerUser(t.app);
    const socket = await connect(t.url, accessToken);
    expect(socket.connected).toBe(true);
  });

  it('disconnects the socket when its token expires', async () => {
    const { user } = await registerUser(t.app);
    const shortLived = await t.app.get(JwtService).signAsync({ sub: user.id, username: user.username }, { expiresIn: '1s' });
    const socket = await connect(t.url, shortLived);
    const reason = await new Promise<string>((resolve) => socket.once('disconnect', resolve));
    expect(reason).toBe('io server disconnect');
    await expect(connect(t.url, shortLived)).rejects.toThrow(WsErrorCode.Unauthorized);
  });
});
