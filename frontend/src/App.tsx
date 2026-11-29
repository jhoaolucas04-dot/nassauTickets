import { useCallback, useEffect, useRef, useState } from 'react';
import './App.css';

type Ticket = {
  id: string;
  numero: string;
  tipo: string;
  status: string;
  dataEmissao: string;
  guiche?: string;
  attendant?: string;
  first?: string;
  second?: string;
  start?: string;
  end?: string;
};

type Call = {
  id: string;
  numero: string;
  tipo: string;
  guiche: string;
  repeat: boolean;
};

type Session = {
  token: string;
  name: string;
  manager: boolean;
};

type PublicData = {
  open: boolean;
  calls: Call[];
  demo: boolean;
};

type Config = {
  users: { name: string; login: string; manager: boolean }[];
  desks: string[];
};

const names: Record<string, string> = {
  SP: 'Prioritária',
  SE: 'Retirada de exames',
  SG: 'Atendimento geral',
};

const descriptions: Record<string, string> = {
  SP: 'Idosos (60+), gestantes, lactantes, PCD e pessoas com criança de colo',
  SE: 'Entrega de laudos, resultados impressos e protocolos',
  SG: 'Coleta, cadastro, orçamentos e demais solicitações',
};

const fmt = (value?: string) =>
  value ? new Date(value).toLocaleString('pt-BR', { timeZone: 'America/Recife' }) : '—';

const fmtTime = (value?: string) =>
  value
    ? new Date(value).toLocaleTimeString('pt-BR', {
        timeZone: 'America/Recife',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '—';

const today = () =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Recife' }).format(new Date());

const isActive = (status: string) =>
  ['CHAMADA', 'CHAMADA_NOVAMENTE', 'EM_ATENDIMENTO'].includes(status);

function App() {
  const [page, setPage] = useState('Totem');
  const [session, setSession] = useState<Session | null>(null);
  const [pub, setPub] = useState<PublicData | null>(null);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [desks, setDesks] = useState<string[]>([]);
  const [desk, setDesk] = useState('Guichê 1');
  const [issued, setIssued] = useState<Ticket | null>(null);
  const [error, setError] = useState('');
  const [offline, setOffline] = useState(false);
  const [busy, setBusy] = useState(false);
  const [audio, setAudio] = useState(false);
  const [period, setPeriod] = useState(today());
  const [report, setReport] = useState<Ticket[] | null>(null);
  const [config, setConfig] = useState<Config | null>(null);
  const [nowText, setNowText] = useState(() => fmtTime(new Date().toISOString()));
  const heard = useRef(new Set<string>());

  const api = useCallback(
    async <T,>(path: string, body?: object): Promise<T> => {
      const response = await fetch(`/api/${path}`, {
        method: body ? 'POST' : 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...(session ? { Authorization: `Bearer ${session.token}` } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Não foi possível concluir a operação.');
      return data as T;
    },
    [session]
  );

  const refresh = useCallback(async () => {
    setNowText(fmtTime(new Date().toISOString()));
    try {
      const publicData = await api<PublicData>('public');
      setPub(publicData);
      setOffline(false);
      if (session) {
        const staff = await api<{ tickets: Ticket[]; desks: string[] }>('staff');
        setTickets(staff.tickets);
        setDesks(staff.desks);
        setDesk(current =>
          staff.desks.includes(current) ? current : staff.desks[0] || 'Guichê 1'
        );
      }
    } catch {
      setOffline(true);
    }
  }, [api, session]);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), 2500);
    return () => window.clearInterval(timer);
  }, [refresh]);

  useEffect(() => {
    if (!pub || page !== 'Painel' || !audio || !('speechSynthesis' in window)) return;
    for (const call of [...pub.calls].reverse()) {
      if (heard.current.has(call.id)) continue;
      heard.current.add(call.id);
      const message = new SpeechSynthesisUtterance(
        `${call.repeat ? 'Última chamada. ' : ''}Senha ${names[call.tipo] || call.tipo}, ${call.numero
          .slice(-3)
          .split('')
          .join(' ')}, ${call.guiche}`
      );
      message.lang = 'pt-BR';
      window.speechSynthesis.speak(message);
    }
  }, [pub, page, audio]);

  async function run(task: () => Promise<unknown>) {
    setBusy(true);
    setError('');
    try {
      await task();
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Ocorreu um erro inesperado.');
    } finally {
      setBusy(false);
    }
  }

  const waiting = tickets.filter(ticket => ticket.status === 'AGUARDANDO');
  const current = tickets.find(ticket => ticket.guiche === desk && isActive(ticket.status));
  const countByType = (type: string) => waiting.filter(ticket => ticket.tipo === type).length;
  const action = (ticket: Ticket, actionName: string) =>
    run(() => api('action', { id: ticket.id, action: actionName }));
  const loadConfig = async () => setConfig(await api<Config>('config'));

  const navigate = (target: string) => {
    setPage(target);
    setError('');
    if (target === 'Cadastros') void run(loadConfig);
  };

  const logout = () =>
    run(async () => {
      await api('logout', {});
      setSession(null);
      setTickets([]);
      setReport(null);
      setConfig(null);
      setPage('Totem');
    });

  const issueTicket = (type: string) =>
    run(async () => {
      setIssued(await api<Ticket>('issue', { tipo: type }));
    });

  const exportCsv = () => {
    if (!report) return;
    const rows = [
      [
        'Senha',
        'Tipo',
        'Status',
        'Emissão',
        'Atendente',
        'Guichê',
        'Primeira chamada',
        'Segunda chamada',
        'Início',
        'Fim',
      ],
      ...report.map(ticket => [
        ticket.numero,
        ticket.tipo,
        ticket.status,
        ticket.dataEmissao,
        ticket.attendant,
        ticket.guiche,
        ticket.first,
        ticket.second,
        ticket.start,
        ticket.end,
      ]),
    ];
    const blob = new Blob(
      [
        '\uFEFF' +
          rows
            .map(row => row.map(value => `"${String(value ?? '').replaceAll('"', '""')}"`).join(';'))
            .join('\n'),
      ],
      { type: 'text/csv;charset=utf-8' }
    );
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `relatorio-${period}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const pageLinks = [
    'Totem',
    'Painel',
    'Atendente',
    ...(session?.manager ? ['Relatórios', 'Cadastros'] : []),
  ];

  const isBoard = page === 'Painel';

  return (
    <div className={`workspace ${isBoard ? 'workspace-tv' : ''}`}>
      <header className="sysbar">
        <div className="sysbar-left">
          <a
            className="sys-brand"
            href="#"
            onClick={event => {
              event.preventDefault();
              navigate('Totem');
            }}
          >
            <span className="sys-tag">LAB</span>
            <strong>nassauTickets</strong>
          </a>

          <nav className="sys-tabs" aria-label="Modos do sistema">
            {pageLinks.map(link => (
              <button
                key={link}
                className={page === link ? 'sys-tab active' : 'sys-tab'}
                onClick={() => navigate(link)}
              >
                {link}
              </button>
            ))}
          </nav>
        </div>

        <div className="sysbar-right">
          {pub?.demo && <span className="sys-flag">DEMO</span>}
          <span
            className={`sys-status ${
              offline ? 'is-offline' : pub?.open ? 'is-open' : 'is-closed'
            }`}
          >
            <i />
            {offline ? 'Offline' : pub?.open ? 'Aberto · 07h–17h' : 'Encerrado'}
          </span>
          <span className="sys-clock">{nowText}</span>
          {session && (
            <button className="sys-logout" onClick={() => void logout()} disabled={busy}>
              Sair · {session.name}
            </button>
          )}
        </div>
      </header>

      {(offline || error) && (
        <div className="sys-alerts">
          {offline && (
            <div className="alert-strip alert-warn" role="alert">
              Sem conexão com a API em localhost:3001.
            </div>
          )}
          {error && (
            <div className="alert-strip alert-err" role="alert">
              {error}
            </div>
          )}
        </div>
      )}

      {page === 'Totem' && (
        <main className="kiosk-screen">
          <aside className="kiosk-aside">
            <div>
              <span className="unit-label">UNIDADE RECEPÇÃO · TÉRREO</span>
              <h1>Retirada de senha</h1>
              <p>Toque na categoria correspondente ao seu atendimento.</p>
            </div>

            <dl className="kiosk-rules">
              <div>
                <dt>Horário</dt>
                <dd>Segunda a sexta, 07h00 às 17h00</dd>
              </div>
              <div>
                <dt>Identificação</dt>
                <dd>Não é necessário CPF ou documento para emitir</dd>
              </div>
              <div>
                <dt>Chamada</dt>
                <dd>Acompanhe o código no painel da sala de espera</dd>
              </div>
            </dl>
          </aside>

          <section className="kiosk-main">
            {!issued ? (
              <>
                <div className="kiosk-grid">
                  {(['SP', 'SE', 'SG'] as const).map(type => (
                    <button
                      className={`kiosk-btn kiosk-${type.toLowerCase()}`}
                      key={type}
                      disabled={busy || offline || !pub?.open}
                      onClick={() => void issueTicket(type)}
                    >
                      <span className="kiosk-code">{type}</span>
                      <span className="kiosk-info">
                        <strong>{names[type]}</strong>
                        <small>{descriptions[type]}</small>
                      </span>
                      <span className="kiosk-go" aria-hidden="true">
                        →
                      </span>
                    </button>
                  ))}
                </div>

                {!pub?.open && !pub?.demo && (
                  <div className="kiosk-closed">
                    Expediente encerrado. A emissão de senhas reabre às 07h00.
                  </div>
                )}
              </>
            ) : (
              <div className="slip" aria-live="polite">
                <div className="slip-top">
                  <span>COMPROVANTE DE SENHA</span>
                  <span>{fmt(issued.dataEmissao)}</span>
                </div>
                <div className="slip-code">{issued.numero}</div>
                <div className="slip-meta">
                  <div>
                    <small>CATEGORIA</small>
                    <strong>{names[issued.tipo] || issued.tipo}</strong>
                  </div>
                  <div>
                    <small>STATUS</small>
                    <strong>Aguardando chamada</strong>
                  </div>
                </div>
                <button className="btn-solid slip-done" onClick={() => setIssued(null)}>
                  Concluir e voltar
                </button>
              </div>
            )}
          </section>
        </main>
      )}

      {page === 'Painel' && (
        <main className="tv-screen" aria-live="polite">
          <section className="tv-primary">
            <div className="tv-head">
              <span>CHAMADA ATUAL</span>
              <button
                className={`tv-audio ${audio ? 'on' : ''}`}
                onClick={() => {
                  setAudio(true);
                  if ('speechSynthesis' in window) {
                    const message = new SpeechSynthesisUtterance('Aviso sonoro ativado.');
                    message.lang = 'pt-BR';
                    speechSynthesis.speak(message);
                  }
                }}
              >
                {audio ? 'Som ligado' : 'Ligar som'}
              </button>
            </div>

            {pub?.calls[0] ? (
              <div className="tv-current">
                <div className="tv-ticket">
                  <span className={`tv-badge tv-${pub.calls[0].tipo.toLowerCase()}`}>
                    {names[pub.calls[0].tipo] || pub.calls[0].tipo}
                    {pub.calls[0].repeat ? ' · ÚLTIMA CHAMADA' : ''}
                  </span>
                  <strong>{pub.calls[0].numero}</strong>
                </div>
                <div className="tv-counter">
                  <small>GUICHÊ</small>
                  <strong>{pub.calls[0].guiche}</strong>
                </div>
              </div>
            ) : (
              <div className="tv-idle">
                <strong>Aguardando chamada</strong>
                <span>As senhas chamadas aparecerão nesta tela.</span>
              </div>
            )}
          </section>

          <aside className="tv-sidebar">
            <h2>Últimas chamadas</h2>
            <div className="tv-list">
              {pub?.calls.slice(1, 5).map(call => (
                <div className="tv-item" key={call.id}>
                  <div>
                    <strong>{call.numero}</strong>
                    <span>{names[call.tipo] || call.tipo}</span>
                  </div>
                  <b>{call.guiche}</b>
                </div>
              ))}
              {(!pub?.calls.length || pub.calls.length === 1) && (
                <p className="tv-empty">Nenhuma chamada anterior hoje.</p>
              )}
            </div>
          </aside>
        </main>
      )}

      {page === 'Atendente' &&
        (!session ? (
          <main className="auth-screen">
            <div className="auth-box">
              <h1>Acesso restrito</h1>
              <p>Entre com seu usuário de atendente ou gestor para operar a fila.</p>
              <form
                className="auth-form"
                onSubmit={event => {
                  event.preventDefault();
                  const form = new FormData(event.currentTarget);
                  void run(async () =>
                    setSession(
                      await api<Session>('login', {
                        login: form.get('login'),
                        password: form.get('password'),
                      })
                    )
                  );
                }}
              >
                <label>
                  Usuário
                  <input name="login" autoComplete="username" required />
                </label>
                <label>
                  Senha
                  <input name="password" type="password" autoComplete="current-password" required />
                </label>
                <button className="btn-solid" disabled={busy || offline}>
                  {busy ? 'Autenticando…' : 'Entrar no terminal'}
                </button>
              </form>
            </div>
          </main>
        ) : (
          <main className="desk-screen">
            <aside className="desk-rail">
              <div className="rail-block">
                <label>
                  Guichê ativo
                  <select value={desk} onChange={event => setDesk(event.target.value)}>
                    {desks.map(item => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="rail-block">
                <span className="rail-title">FILA AGUARDANDO ({waiting.length})</span>
                <div className="rail-counts">
                  {(['SP', 'SE', 'SG'] as const).map(type => (
                    <div className={`rail-stat stat-${type.toLowerCase()}`} key={type}>
                      <span>
                        <b>{type}</b> {names[type]}
                      </span>
                      <strong>{countByType(type)}</strong>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rail-note">
                Regra de alternância: SP → SE → SP → SG.
              </div>
            </aside>

            <section className="desk-work">
              {!current ? (
                <div className="desk-ready">
                  <div>
                    <span className="rail-title">{desk.toUpperCase()} · LIVRE</span>
                    <h1>Pronto para chamar</h1>
                    <p>
                      {waiting.length
                        ? `${waiting.length} senha(s) aguardando na fila.`
                        : 'Nenhuma senha aguardando no momento.'}
                    </p>
                  </div>
                  <button
                    className="btn-solid btn-lg"
                    disabled={busy || offline || !waiting.length || !pub?.open}
                    onClick={() => void run(() => api('next', { desk }))}
                  >
                    {busy ? 'Chamando…' : 'Chamar próxima senha'}
                  </button>
                </div>
              ) : (
                <div className="desk-active">
                  <div className="desk-active-head">
                    <div>
                      <span className="rail-title">
                        {desk.toUpperCase()} · {names[current.tipo] || current.tipo}
                      </span>
                      <h1>{current.numero}</h1>
                    </div>
                    <span className="status-tag">{current.status.replaceAll('_', ' ')}</span>
                  </div>

                  <div className="desk-actions">
                    {current.status === 'CHAMADA' && (
                      <button
                        className="btn-outline"
                        disabled={busy || offline}
                        onClick={() => void action(current, 'repeat')}
                      >
                        Chamar novamente (2ª)
                      </button>
                    )}
                    {['CHAMADA', 'CHAMADA_NOVAMENTE'].includes(current.status) && (
                      <button
                        className="btn-solid"
                        disabled={busy || offline}
                        onClick={() => void action(current, 'start')}
                      >
                        Iniciar atendimento
                      </button>
                    )}
                    {current.status === 'CHAMADA_NOVAMENTE' && (
                      <button
                        className="btn-danger"
                        disabled={busy || offline}
                        onClick={() => void action(current, 'absent')}
                      >
                        Não compareceu
                      </button>
                    )}
                    {current.status === 'EM_ATENDIMENTO' && (
                      <button
                        className="btn-solid"
                        disabled={busy || offline}
                        onClick={() => void action(current, 'finish')}
                      >
                        Finalizar atendimento
                      </button>
                    )}
                  </div>
                </div>
              )}
            </section>
          </main>
        ))}

      {page === 'Relatórios' && session?.manager && (
        <main className="admin-screen">
          <div className="admin-top">
            <div>
              <h1>Relatórios e auditoria</h1>
              <p>Consulta por dia (AAAA-MM-DD) ou mês (AAAA-MM).</p>
            </div>
            <form
              className="inline-filter"
              onSubmit={event => {
                event.preventDefault();
                void run(async () => setReport(await api<Ticket[]>('report', { period })));
              }}
            >
              <input
                value={period}
                onChange={event => setPeriod(event.target.value)}
                required
                pattern="[0-9]{4}-[0-9]{2}(-[0-9]{2})?"
                aria-label="Período"
              />
              <button className="btn-solid" disabled={busy || offline}>
                Consultar
              </button>
            </form>
          </div>

          {report && (
            <>
              <div className="kpi-strip">
                <div>
                  <span>Emitidas</span>
                  <strong>{report.length}</strong>
                </div>
                <div>
                  <span>Atendidas</span>
                  <strong>{report.filter(ticket => ticket.status === 'ATENDIDA').length}</strong>
                </div>
                <div>
                  <span>Não compareceram</span>
                  <strong>
                    {report.filter(ticket => ticket.status === 'NÃO_COMPARECEU').length}
                  </strong>
                </div>
                {(['SP', 'SE', 'SG'] as const).map(type => {
                  const all = report.filter(ticket => ticket.tipo === type);
                  const done = all.filter(ticket => ticket.start && ticket.end);
                  const average = done.length
                    ? done.reduce(
                        (sum, ticket) =>
                          sum + (Date.parse(ticket.end!) - Date.parse(ticket.start!)) / 60000,
                        0
                      ) / done.length
                    : null;
                  return (
                    <div key={type}>
                      <span>TMA {type}</span>
                      <strong>{average === null ? '—' : `${average.toFixed(1)}m`}</strong>
                    </div>
                  );
                })}
              </div>

              <div className="table-bar">
                <span>{report.length} registro(s) encontrado(s)</span>
                <button className="btn-outline" onClick={exportCsv}>
                  Exportar CSV
                </button>
              </div>

              <div className="grid-table">
                <table>
                  <thead>
                    <tr>
                      {[
                        'Senha',
                        'Tipo',
                        'Status',
                        'Emissão',
                        'Atendente',
                        'Guichê',
                        '1ª chamada',
                        '2ª chamada',
                        'Início',
                        'Fim',
                      ].map(label => (
                        <th key={label}>{label}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {report.map(ticket => (
                      <tr key={ticket.id}>
                        <td>
                          <strong>{ticket.numero}</strong>
                        </td>
                        <td>{ticket.tipo}</td>
                        <td>{ticket.status.replaceAll('_', ' ')}</td>
                        <td>{fmt(ticket.dataEmissao)}</td>
                        <td>{ticket.attendant || '—'}</td>
                        <td>{ticket.guiche || '—'}</td>
                        <td>{fmt(ticket.first)}</td>
                        <td>{fmt(ticket.second)}</td>
                        <td>{fmt(ticket.start)}</td>
                        <td>{fmt(ticket.end)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </main>
      )}

      {page === 'Cadastros' && session?.manager && (
        <main className="admin-screen">
          <div className="admin-top">
            <div>
              <h1>Equipe e guichês</h1>
              <p>Gerenciamento de acessos e pontos de atendimento.</p>
            </div>
          </div>

          <div className="split-admin">
            <section className="panel-box">
              <h2>Novo usuário</h2>
              <form
                className="stack-form"
                onSubmit={event => {
                  event.preventDefault();
                  const form = event.currentTarget;
                  void run(async () => {
                    await api('users', Object.fromEntries(new FormData(form)));
                    form.reset();
                    await loadConfig();
                  });
                }}
              >
                <label>
                  Nome
                  <input name="name" required />
                </label>
                <label>
                  Login
                  <input name="login" required />
                </label>
                <label>
                  Senha (mín. 8 caracteres)
                  <input name="password" type="password" minLength={8} required />
                </label>
                <button className="btn-solid" disabled={busy || offline}>
                  Cadastrar usuário
                </button>
              </form>

              <div className="simple-list">
                {config?.users.map(user => (
                  <div key={user.login}>
                    <span>
                      <strong>{user.name}</strong> <small>({user.login})</small>
                    </span>
                    <em>{user.manager ? 'Gestor' : 'Atendente'}</em>
                  </div>
                ))}
              </div>
            </section>

            <section className="panel-box">
              <h2>Novo guichê</h2>
              <form
                className="stack-form"
                onSubmit={event => {
                  event.preventDefault();
                  const form = event.currentTarget;
                  void run(async () => {
                    await api('desks', Object.fromEntries(new FormData(form)));
                    form.reset();
                    await loadConfig();
                  });
                }}
              >
                <label>
                  Identificação
                  <input name="name" placeholder="Ex: Guichê 3" required />
                </label>
                <button className="btn-solid" disabled={busy || offline}>
                  Adicionar guichê
                </button>
              </form>

              <div className="simple-list">
                {config?.desks.map(item => (
                  <div key={item}>
                    <strong>{item}</strong>
                    <em>Ativo</em>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </main>
      )}
    </div>
  );
}

export default App;
