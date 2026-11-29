import http from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';

const db = new DatabaseSync(
  process.env.DB_FILE || new URL('./tickets.sqlite', import.meta.url).pathname
);

db.exec(`PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS state(id INTEGER PRIMARY KEY, data TEXT);`);

const hash = (p, s) => scryptSync(p, s, 64).toString('hex');

function user(name, login, password, manager = false) {
  const salt = randomUUID();
  return { name, login, salt, hash: hash(password, salt), manager };
}

if (!db.prepare('SELECT id FROM state').get()) {
  db.prepare('INSERT INTO state VALUES(1,?)').run(
    JSON.stringify({
      tickets: [],
      events: [],
      users: [
        user('Gestor', 'gestor', process.env.ADMIN_PASSWORD || 'Gestor123!', true),
        user('Atendente', 'atendente', process.env.STAFF_PASSWORD || 'Atende123!')
      ],
      desks: ['Guichê 1', 'Guichê 2'],
      turn: 0
    })
  );
}

const sessions = new Map();
const types = ['SP', 'SE', 'SG'];
const active = ['CHAMADA', 'CHAMADA_NOVAMENTE', 'EM_ATENDIMENTO'];

const fail = (message, status = 400) => {
  throw Object.assign(new Error(message), { status });
};

const fmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Recife',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  hourCycle: 'h23'
});

function clock() {
  const d = new Date();
  const parts = fmt.formatToParts(d);
  const p = Object.fromEntries(parts.map(x => [x.type, x.value]));
  return {
    now: d.toISOString(),
    day: `${p.year}-${p.month}-${p.day}`,
    open: process.env.DEMO_MODE === '1' || (+p.hour >= 7 && +p.hour < 17)
  };
}

export function pick(tickets, turn) {
  for (let i = 0; i < 4; i++) {
    const order = ['SP', 'SE', 'SP', 'SG'];
    const pos = (turn + i) % 4;
    const t = tickets.find(t => t.status === 'AGUARDANDO' && t.tipo === order[pos]);
    if (t) return { t, turn: (pos + 1) % 4 };
  }
  return null;
}

function transaction(fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const raw = db.prepare('SELECT data FROM state WHERE id=1').get().data;
    const s = JSON.parse(raw);
    const c = clock();
    s.events = s.events.filter(e => e.day === c.day);
    for (const t of s.tickets) {
      if (
        (t.day !== c.day || !c.open) &&
        ['AGUARDANDO', 'CHAMADA', 'CHAMADA_NOVAMENTE'].includes(t.status)
      ) {
        t.status = 'NÃO_COMPARECEU';
        t.reason = 'Fim do expediente';
      }
    }
    const result = fn(s, c);
    const out = JSON.stringify(s);
    if (out !== raw) {
      db.prepare('UPDATE state SET data=? WHERE id=1').run(out);
    }
    db.exec('COMMIT');
    return result;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

function route(s, c, method, path, b, token) {
  const login = sessions.get(token);
  const u = s.users.find(x => x.login === login);
  const auth = () => {
    if (!u) fail('Faça login.', 401);
  };
  const manager = () => {
    auth();
    if (!u.manager) fail('Acesso restrito.', 403);
  };
  const opened = () => {
    if (!c.open) fail('Expediente encerrado (7h–17h).');
  };

  if (path === '/api/login' && method === 'POST') {
    const a = s.users.find(x => x.login === b.login);
    if (
      !a ||
      typeof b.password !== 'string' ||
      !timingSafeEqual(Buffer.from(a.hash, 'hex'), Buffer.from(hash(b.password, a.salt), 'hex'))
    ) {
      fail('Credenciais inválidas.', 401);
    }
    const token = randomUUID();
    sessions.set(token, a.login);
    return { token, name: a.name, manager: a.manager };
  }

  if (path === '/api/logout' && method === 'POST') {
    sessions.delete(token);
    return {};
  }

  if (path === '/api/public' && method === 'GET') {
    return {
      open: c.open,
      day: c.day,
      calls: s.events.filter(e => e.day === c.day).slice(-5).reverse(),
      demo: process.env.DEMO_MODE === '1'
    };
  }

  if (path === '/api/issue' && method === 'POST') {
    opened();
    if (!types.includes(b.tipo)) fail('Tipo inválido.');
    const n = s.tickets.filter(t => t.day === c.day && t.tipo === b.tipo).length + 1;
    if (n > 999) fail('Limite diário atingido.');
    const t = {
      id: randomUUID(),
      numero: c.day.slice(2).replaceAll('-', '') + '-' + b.tipo + String(n).padStart(3, '0'),
      tipo: b.tipo,
      day: c.day,
      dataEmissao: c.now,
      status: 'AGUARDANDO',
      history: [
        { status: 'EMITIDA', at: c.now },
        { status: 'AGUARDANDO', at: c.now }
      ]
    };
    s.tickets.push(t);
    return t;
  }

  auth();

  if (path === '/api/staff' && method === 'GET') {
    return {
      desks: s.desks,
      tickets: s.tickets.filter(t => t.day === c.day || active.includes(t.status)),
      open: c.open
    };
  }

  if (path === '/api/next' && method === 'POST') {
    opened();
    if (!s.desks.includes(b.desk)) fail('Guichê inválido.');
    if (
      s.tickets.some(
        t => active.includes(t.status) && (t.guiche === b.desk || t.attendant === u.login)
      )
    ) {
      fail('Guichê ou atendente ocupado.');
    }
    if (s.turnDay !== c.day) {
      s.turn = 0;
      s.turnDay = c.day;
    }
    const p = pick(
      s.tickets.filter(t => t.day === c.day),
      s.turn
    );
    if (!p) fail('Fila vazia.');
    s.turn = p.turn;
    const t = p.t;
    Object.assign(t, { status: 'CHAMADA', guiche: b.desk, attendant: u.login, first: c.now });
    t.history.push({ status: t.status, at: c.now });
    s.events.push({
      id: randomUUID(),
      day: c.day,
      numero: t.numero,
      tipo: t.tipo,
      guiche: t.guiche,
      at: c.now,
      repeat: false
    });
    return t;
  }

  if (path === '/api/action' && method === 'POST') {
    const t = s.tickets.find(t => t.id === b.id);
    if (!t || t.attendant !== u.login) fail('Senha não pertence ao atendente.', 403);
    const rules = {
      repeat: [['CHAMADA'], 'CHAMADA_NOVAMENTE', 'second'],
      start: [['CHAMADA', 'CHAMADA_NOVAMENTE'], 'EM_ATENDIMENTO', 'start'],
      finish: [['EM_ATENDIMENTO'], 'ATENDIDA', 'end'],
      absent: [['CHAMADA_NOVAMENTE'], 'NÃO_COMPARECEU', 'absent']
    };
    const r = rules[b.action];
    if (!r || !r[0].includes(t.status)) fail('Transição inválida.');
    t.status = r[1];
    t[r[2]] = c.now;
    t.history.push({ status: t.status, at: c.now });
    if (b.action === 'repeat') {
      s.events.push({
        id: randomUUID(),
        day: c.day,
        numero: t.numero,
        tipo: t.tipo,
        guiche: t.guiche,
        at: c.now,
        repeat: true
      });
    }
    return t;
  }

  if (path === '/api/report' && method === 'POST') {
    manager();
    if (!/^\d{4}-\d{2}(-\d{2})?$/.test(b.period)) fail('Período inválido.');
    return s.tickets.filter(t => t.day.startsWith(b.period));
  }

  if (path === '/api/config' && method === 'GET') {
    manager();
    return {
      users: s.users.map(({ name, login, manager }) => ({ name, login, manager })),
      desks: s.desks
    };
  }

  if (path === '/api/users' && method === 'POST') {
    manager();
    if (
      !b.name?.trim() ||
      !/^\w{3,40}$/.test(b.login) ||
      typeof b.password !== 'string' ||
      b.password.length < 8 ||
      s.users.some(x => x.login === b.login)
    ) {
      fail('Dados inválidos ou login existente.');
    }
    s.users.push(user(b.name.trim(), b.login, b.password));
    return {};
  }

  if (path === '/api/desks' && method === 'POST') {
    manager();
    if (typeof b.name !== 'string' || !b.name.trim() || s.desks.includes(b.name.trim())) {
      fail('Guichê inválido ou existente.');
    }
    s.desks.push(b.name.trim());
    return {};
  }

  fail('Rota inexistente.', 404);
}

const server = http.createServer(async (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader(
    'Access-Control-Allow-Origin',
    process.env.FRONTEND_ORIGIN || 'http://localhost:5173'
  );
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');

  if (req.method === 'OPTIONS') {
    res.writeHead(204).end();
    return;
  }

  try {
    let raw = '';
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > 16000) fail('Requisição muito grande.', 413);
    }
    const b = raw ? JSON.parse(raw) : {};
    const result = transaction((s, c) =>
      route(
        s,
        c,
        req.method,
        new URL(req.url, 'http://localhost').pathname,
        b,
        req.headers.authorization?.replace('Bearer ', '')
      )
    );
    res.end(JSON.stringify(result));
  } catch (e) {
    res.statusCode = e.status || 500;
    res.end(JSON.stringify({ error: e.status ? e.message : 'Falha no servidor.' }));
  }
});

if (process.env.NODE_ENV !== 'test') {
  server.listen(Number(process.env.PORT || 3001), '0.0.0.0', () =>
    console.log('API na porta ' + (process.env.PORT || 3001))
  );
  setInterval(() => {
    try {
      transaction(() => null);
    } catch (e) {
      console.error(e.message);
    }
  }, 30000).unref();
}
