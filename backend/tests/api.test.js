import test from 'node:test';
import assert from 'node:assert/strict';
import { computeLoanMetrics, monthlyEquivalent } from '../src/calculations.js';
import { createApp } from '../src/server.js';

test('computeLoanMetrics calculates remaining months and amount from end_date', () => {
  const ref = new Date(2026, 11, 6);
  const metrics = computeLoanMetrics(
    { amount: 300, billing_day: 10, start_date: '2025-12-10', end_date: '2027-02-10' },
    ref
  );
  assert.equal(metrics.months_remaining, 3);
  assert.equal(metrics.remaining_amount, 900);
});

test('monthlyEquivalent converts bimonthly and annual amounts', () => {
  assert.equal(monthlyEquivalent(60, 'bimonthly'), 30);
  assert.equal(monthlyEquivalent(300, 'quarterly'), 100);
  assert.equal(monthlyEquivalent(120, 'annual'), 10);
});

test('computeLoanMetrics respects quarterly frequency', () => {
  const ref = new Date(2026, 0, 1); // 2026-01-01
  const metrics = computeLoanMetrics(
    { amount: 300, billing_day: 15, frequency: 'quarterly', end_date: '2026-12-31' },
    ref
  );
  // Jan 15, Apr 15, Jul 15, Oct 15 => 4 quarterly installments = 1200
  assert.equal(metrics.months_remaining, 4);
  assert.equal(metrics.remaining_amount, 1200);
});

test('Multi-user auth, shared lists, invitations, and security isolation', async () => {
  const { app, db } = createApp({ dbPath: ':memory:', seed: false });
  const server = app.listen(0);
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // Unauthenticated request rejected
    const unauth = await fetch(`${baseUrl}/api/summary`);
    assert.equal(unauth.status, 401);

    // Register User A (Amigo)
    const regA = await (await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Carlos', email: 'carlos@example.com', password: 'password123' })
    })).json();
    assert.ok(regA.token);
    const casaList = regA.lists[0];
    assert.equal(casaList.name, 'Casa');

    // Register User B (Pareja)
    const regB = await (await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Laura', email: 'laura@example.com', password: 'password123' })
    })).json();
    assert.ok(regB.token);

    // User B cannot access User A's list before invite
    const forbidden = await fetch(`${baseUrl}/api/summary?list_id=${casaList.id}`, {
      headers: { Authorization: `Bearer ${regB.token}` }
    });
    assert.equal(forbidden.status, 403);

    // User A invites User B by email
    const invRes = await fetch(`${baseUrl}/api/lists/${casaList.id}/invite`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${regA.token}`
      },
      body: JSON.stringify({ email: 'laura@example.com' })
    });
    assert.equal(invRes.status, 201);

    // User B checks /me and accepts invitation
    const meB = await (await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${regB.token}` }
    })).json();
    assert.equal(meB.invitations.length, 1);

    const acceptRes = await fetch(`${baseUrl}/api/invitations/${meB.invitations[0].id}/accept`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${regB.token}` }
    });
    assert.equal(acceptRes.status, 200);

    // User A adds an expense; User B sees it in the shared list
    await fetch(`${baseUrl}/api/expenses`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${regA.token}`
      },
      body: JSON.stringify({
        list_id: casaList.id,
        title: 'Compra conjunta',
        amount: 65,
        category: 'supermercado',
        date: '2026-12-06'
      })
    });

    const sumB = await (await fetch(`${baseUrl}/api/summary?month=2026-12&list_id=${casaList.id}`, {
      headers: { Authorization: `Bearer ${regB.token}` }
    })).json();
    assert.equal(sumB.totals.variable, 65);

    // Evil CORS origin rejected
    const evilCors = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: 'https://evil.example.com' }
    });
    assert.equal(evilCors.status, 403);

    // User B sees owner_name on shared list and can delete her own extra list
    const meBAfter = await (await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${regB.token}` }
    })).json();
    const sharedCasa = meBAfter.lists.find((l) => l.id === casaList.id);
    assert.equal(sharedCasa.owner_name, 'Carlos');
    const ownCasaB = meBAfter.lists.find((l) => l.owner_id === regB.user.id && l.name === 'Casa');
    const delOwn = await fetch(`${baseUrl}/api/lists/${ownCasaB.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${regB.token}` }
    });
    assert.equal(delOwn.status, 204);

    // User B deletes her account and token is invalidated
    const delAcc = await fetch(`${baseUrl}/api/auth/account`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${regB.token}` }
    });
    assert.equal(delAcc.status, 204);
    const meAfterDel = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${regB.token}` }
    });
    assert.equal(meAfterDel.status, 401);

    // HttpOnly cookie auth + single-use password reset
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'carlos@example.com', password: 'password123' })
    });
    const setCookie = loginRes.headers.get('set-cookie') || '';
    assert.ok(setCookie.includes('cg_session='));
    assert.ok(setCookie.includes('HttpOnly'));
    const cookiePair = setCookie.split(';')[0];

    const meCookie = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: cookiePair }
    });
    assert.equal(meCookie.status, 200);

    const forgot = await (await fetch(`${baseUrl}/api/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'carlos@example.com' })
    })).json();
    assert.ok(forgot.reset_token);

    const resetOk = await fetch(`${baseUrl}/api/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: forgot.reset_token, new_password: 'newpassword456' })
    });
    assert.equal(resetOk.status, 200);

    // Reusing reset token fails
    const resetReuse = await fetch(`${baseUrl}/api/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: forgot.reset_token, new_password: 'anotherpassword' })
    });
    assert.equal(resetReuse.status, 400);

    // Old session invalidated after password reset
    const oldSessionAfterReset = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: cookiePair }
    });
    assert.equal(oldSessionAfterReset.status, 401);

    // Unknown API route returns 404 JSON
    const unknownApi = await fetch(`${baseUrl}/api/does-not-exist`);
    assert.equal(unknownApi.status, 404);

    // Honeypot triggers 400 on register
    const spamReg = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Bot', email: 'bot@example.com', password: 'password123', website: 'http://spam' })
    });
    assert.equal(spamReg.status, 400);
  } finally {
    server.close();
    db.close();
  }
});

async function startTestApp() {
  const { app, db } = createApp({ dbPath: ':memory:', seed: false });
  const server = app.listen(0);
  const { port } = server.address();
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: () => {
      server.close();
      db.close();
    }
  };
}

test('Security: shared list members never expose other users emails', async () => {
  const { baseUrl, close } = await startTestApp();
  try {
    const reg = await (await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Carlos', email: 'carlos@example.com', password: 'password123' })
    })).json();
    assert.ok(reg.token);

    const lists = await (await fetch(`${baseUrl}/api/lists`, {
      headers: { Authorization: `Bearer ${reg.token}` }
    })).json();
    const casa = lists.find((l) => l.name === 'Casa');
    assert.ok(casa.members.length >= 1);
    for (const member of casa.members) {
      assert.equal(Object.prototype.hasOwnProperty.call(member, 'email'), false);
      assert.ok(member.name);
      assert.ok(member.role);
    }
  } finally {
    close();
  }
});

test('Security: account is locked with 429 after 5 consecutive failed logins', async () => {
  const { baseUrl, close } = await startTestApp();
  try {
    await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Victima', email: 'victima@example.com', password: 'password123' })
    });

    for (let attempt = 1; attempt <= 4; attempt += 1) {
      const res = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'victima@example.com', password: 'wrong-password' })
      });
      assert.equal(res.status, 401, `intento ${attempt} debe ser 401`);
    }

    const locked = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'victima@example.com', password: 'wrong-password' })
    });
    assert.equal(locked.status, 429);

    // Even the correct password stays blocked during the lockout window
    const correctWhileLocked = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'victima@example.com', password: 'password123' })
    });
    assert.equal(correctWhileLocked.status, 429);
  } finally {
    close();
  }
});

test('Security: cross-site cookie mutations are blocked with 403 (CSRF)', async () => {
  const { baseUrl, close } = await startTestApp();
  try {
    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Carlos', email: 'carlos@example.com', password: 'password123' })
    });
    const setCookie = regRes.headers.get('set-cookie') || '';
    assert.ok(setCookie.includes('cg_session='));
    const cookiePair = setCookie.split(';')[0];

    const blocked = await fetch(`${baseUrl}/api/lists`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookiePair,
        'Sec-Fetch-Site': 'cross-site'
      },
      body: JSON.stringify({ name: 'Lista CSRF', kind: 'otro' })
    });
    assert.equal(blocked.status, 403);

    const blockedOrigin = await fetch(`${baseUrl}/api/lists`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookiePair,
        Origin: 'https://evil.example.com'
      },
      body: JSON.stringify({ name: 'Lista CSRF origin', kind: 'otro' })
    });
    assert.equal(blockedOrigin.status, 403);

    const sameOrigin = await fetch(`${baseUrl}/api/lists`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookiePair,
        'Sec-Fetch-Site': 'same-origin'
      },
      body: JSON.stringify({ name: 'Lista legítima', kind: 'otro' })
    });
    assert.equal(sameOrigin.status, 201);
  } finally {
    close();
  }
});
