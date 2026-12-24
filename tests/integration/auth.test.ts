import { call, newUser, PASSWORD, uniqueEmail } from './helpers.ts';

describe('auth API', () => {
	it('registers, sets an httpOnly session cookie and returns a bearer token', async () => {
		const email = uniqueEmail();
		const res = await call('POST', '/auth/register', {
			body: { email, password: PASSWORD, displayName: 'Mira', timeZone: 'Asia/Kuala_Lumpur' }
		});
		expect(res.status).toBe(201);
		expect(res.body.user).toMatchObject({
			email,
			displayName: 'Mira',
			timeZone: 'Asia/Kuala_Lumpur'
		});
		expect(res.body.user).not.toHaveProperty('passwordHash');
		expect(res.body.token).toMatch(/^[\w-]{43}$/);
		const cookie = res.headers.get('set-cookie') ?? '';
		expect(cookie).toContain('fermentry_session=');
		expect(cookie).toContain('HttpOnly');
		expect(cookie).toContain('SameSite=Lax');
	});

	it('rejects a duplicate email, whatever its case', async () => {
		const { email } = await newUser();
		const res = await call('POST', '/auth/register', {
			body: { email: email.toUpperCase(), password: PASSWORD, displayName: 'Copy' }
		});
		expect(res.status).toBe(409);
		expect(res.body.error.fields.email).toBeDefined();
	});

	it('validates every field and reports them together', async () => {
		const res = await call('POST', '/auth/register', {
			body: { email: 'nope', password: 'short', displayName: '', timeZone: 'Mars/Base' }
		});
		expect(res.status).toBe(422);
		expect(Object.keys(res.body.error.fields).sort()).toEqual([
			'displayName',
			'email',
			'password',
			'timeZone'
		]);
	});

	it('signs in with the right password only', async () => {
		const { email } = await newUser();
		const wrong = await call('POST', '/auth/login', {
			body: { email, password: 'wrong-password' }
		});
		expect(wrong.status).toBe(401);
		const unknown = await call('POST', '/auth/login', {
			body: { email: uniqueEmail(), password: PASSWORD }
		});
		expect(unknown.status).toBe(401);
		expect(unknown.body.error.message).toBe(wrong.body.error.message);
		const ok = await call('POST', '/auth/login', {
			body: { email: ` ${email.toUpperCase()} `, password: PASSWORD }
		});
		expect(ok.status).toBe(200);
		expect(ok.body.user.email).toBe(email);
	});

	it('protects /auth/me and ends the session on logout', async () => {
		expect((await call('GET', '/auth/me')).status).toBe(401);
		const { token, email } = await newUser();
		const me = await call('GET', '/auth/me', { token });
		expect(me.status).toBe(200);
		expect(me.body.email).toBe(email);
		expect((await call('POST', '/auth/logout', { token })).status).toBe(204);
		expect((await call('GET', '/auth/me', { token })).status).toBe(401);
		expect((await call('GET', '/auth/me', { token: 'not-a-real-token' })).status).toBe(401);
	});

	it('updates the profile with validation', async () => {
		const { token } = await newUser();
		const ok = await call('PATCH', '/auth/me', {
			token,
			body: { displayName: 'Renamed', timeZone: 'Europe/Berlin' }
		});
		expect(ok.status).toBe(200);
		expect(ok.body).toMatchObject({ displayName: 'Renamed', timeZone: 'Europe/Berlin' });
		const bad = await call('PATCH', '/auth/me', {
			token,
			body: { displayName: '', timeZone: 'X' }
		});
		expect(bad.status).toBe(422);
		expect(bad.body.error.fields).toHaveProperty('displayName');
		expect(bad.body.error.fields).toHaveProperty('timeZone');
	});

	it('changing the password signs out other sessions but keeps this one', async () => {
		const { token, email } = await newUser();
		const other = await call('POST', '/auth/login', { body: { email, password: PASSWORD } });
		const wrong = await call('POST', '/auth/password', {
			token,
			body: { currentPassword: 'not-it-at-all', newPassword: 'a-brand-new-secret' }
		});
		expect(wrong.status).toBe(422);
		const changed = await call('POST', '/auth/password', {
			token,
			body: { currentPassword: PASSWORD, newPassword: 'a-brand-new-secret' }
		});
		expect(changed.status).toBe(204);
		expect((await call('GET', '/auth/me', { token })).status).toBe(200);
		expect((await call('GET', '/auth/me', { token: other.body.token })).status).toBe(401);
		const relogin = await call('POST', '/auth/login', {
			body: { email, password: 'a-brand-new-secret' }
		});
		expect(relogin.status).toBe(200);
	});

	it('deletes the account only with the password', async () => {
		const { token, email } = await newUser();
		expect((await call('DELETE', '/auth/me', { token, body: { password: 'nope' } })).status).toBe(
			422
		);
		expect((await call('DELETE', '/auth/me', { token, body: { password: PASSWORD } })).status).toBe(
			204
		);
		expect(
			(await call('POST', '/auth/login', { body: { email, password: PASSWORD } })).status
		).toBe(401);
	});

	it('only accepts JSON bodies', async () => {
		const form = await call('POST', '/auth/login', {
			body: 'email=a&password=b',
			headers: { 'content-type': 'text/plain' }
		});
		expect(form.status).toBe(415);
		const broken = await call('POST', '/auth/login', { body: '{"email":' });
		expect(broken.status).toBe(400);
	});

	it('reports health with the database status', async () => {
		const res = await call('GET', '/health');
		expect(res.status).toBe(200);
		expect(res.body).toEqual({ status: 'ok', database: 'ok' });
	});
});
