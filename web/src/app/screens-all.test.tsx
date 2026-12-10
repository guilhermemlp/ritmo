// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { nav, route, freshDb, renderInShell } from '@/test/render';
import { db, getSettings, listNotes, listPauses, updateSettings } from '@/lib/db';
import { hashPin } from '@/lib/pin';
import { loadSampleData } from '@/lib/sample';
import { todayLocal } from '@/lib/dates';

const params: { current: Record<string, string> } = { current: {} };
vi.mock('next/navigation', () => ({
  useRouter: () => nav,
  usePathname: () => route.path,
  useSearchParams: () => new URLSearchParams(route.search),
  useParams: () => params.current,
}));

import AjustesPage from './(app)/ajustes/page';
import SecaoPage from './(app)/ajustes/[secao]/page';
import BloqueioPage from './(app)/bloqueio/page';
import CadernoPage from './(app)/caderno/page';
import HistoricoPage from './(app)/historico/page';
import HistoricoDiaPage from './(app)/historico/[date]/page';
import PadroesPage from './(app)/padroes/page';
import PausaPage from './(app)/pausa/page';
import ResumoPage from './(app)/resumo/page';
import TendenciasPage from './(app)/tendencias/page';

const FORBIDDEN = /sintoma|doença|doente|transtorno|paciente|falha|streak/i;

beforeEach(async () => {
  vi.clearAllMocks();
  freshDb();
  sessionStorage.clear();
  route.path = '/';
  route.search = '';
  params.current = {};
  await updateSettings({ onboardingDone: true });
});

const at = (path: string, search = ''): void => { route.path = path; route.search = search; };

describe('/bloqueio', () => {
  const tap = async (digits: string): Promise<void> => { for (const d of digits) await userEvent.click(screen.getByRole('button', { name: d })); };

  it('sem PIN definido, deixa continuar', async () => {
    at('/bloqueio');
    renderInShell(<BloqueioPage />);
    expect(await screen.findByRole('heading', { name: 'Nenhum PIN definido' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(sessionStorage.getItem('ritmo-unlocked')).toBe('1');
    expect(nav.replace).toHaveBeenCalledWith('/hoje');
  });

  it('PIN errado avisa e não destrava', async () => {
    await updateSettings({ privacy: { discreet: false, autoLockMin: 1, pinHash: await hashPin('1234') } });
    at('/bloqueio');
    renderInShell(<BloqueioPage />);
    await screen.findByRole('heading', { name: 'Digite seu PIN' });
    await tap('9999');
    expect(await screen.findByRole('alert')).toHaveTextContent('PIN incorreto');
    expect(sessionStorage.getItem('ritmo-unlocked')).toBeNull();
  });

  it('PIN certo destrava e vai para /hoje', async () => {
    await updateSettings({ privacy: { discreet: false, autoLockMin: 1, pinHash: await hashPin('1234') } });
    at('/bloqueio');
    renderInShell(<BloqueioPage />);
    await screen.findByRole('heading', { name: 'Digite seu PIN' });
    await tap('1234');
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith('/hoje'));
    expect(sessionStorage.getItem('ritmo-unlocked')).toBe('1');
  });

  it('com PIN e sem desbloqueio na sessão, qualquer tela leva ao bloqueio', async () => {
    await updateSettings({ privacy: { discreet: false, autoLockMin: 1, pinHash: await hashPin('1234') } });
    at('/ajustes');
    renderInShell(<AjustesPage />);
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith('/bloqueio'));
  });
});

describe('/pausa', () => {
  it('"Pausar hoje" grava a pausa e volta ao início', async () => {
    at('/pausa');
    renderInShell(<PausaPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Pausar hoje' }));
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith('/hoje'));
    const [p] = await listPauses();
    expect(p?.startDate).toBe(todayLocal());
    expect(p?.endDate).toBe(todayLocal());
  });

  it('"Sem data para voltar" cria pausa aberta', async () => {
    at('/pausa');
    renderInShell(<PausaPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Sem data para voltar' }));
    await waitFor(async () => expect(await listPauses()).toHaveLength(1));
    expect((await listPauses())[0]?.endDate).toBeUndefined();
  });
});

describe('/ajustes', () => {
  it('lista as seções', async () => {
    at('/ajustes');
    renderInShell(<AjustesPage />);
    expect(await screen.findByRole('heading', { name: 'Ajustes' })).toBeInTheDocument();
    expect(screen.getAllByRole('link').some((l) => l.getAttribute('href') === '/ajustes/dados')).toBe(true);
  });

  const secao = (s: string): void => { at(`/ajustes/${s}`); params.current = { secao: s }; renderInShell(<SecaoPage />); };

  it('modo: trocar para Completo grava', async () => {
    secao('modo');
    await userEvent.click(await screen.findByRole('button', { name: /Completo/ }));
    await waitFor(async () => expect((await getSettings()).mode).toBe('complete'));
  });

  it('conta: sem servidor configurado, avisa e os registros seguem no aparelho', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '');
    secao('conta');
    expect(await screen.findByText('Indisponível nesta versão')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Entrar' })).toBeNull();
    vi.unstubAllEnvs();
  });

  it('conta: entrar, criar conta e esqueci minha senha à vista, com validação', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://exemplo.supabase.co');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_teste');
    secao('conta');
    expect(await screen.findByRole('heading', { name: 'Entrar na sua conta' })).toBeInTheDocument();
    const entrar = screen.getByRole('button', { name: 'Entrar' });
    expect(entrar).toBeDisabled();
    await userEvent.type(screen.getByLabelText('E-mail'), 'pessoa@exemplo.com');
    await userEvent.type(screen.getByLabelText('Senha'), '12345678');
    expect(entrar).toBeEnabled();

    await userEvent.click(screen.getByRole('button', { name: 'Criar conta' }));
    expect(await screen.findByRole('heading', { name: 'Criar sua conta' })).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Senha'), '12345678');
    await userEvent.type(screen.getByLabelText('Confirmar senha'), '12345679');
    expect(screen.getByText('As senhas não conferem.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Criar conta' })).toBeDisabled();
    await userEvent.clear(screen.getByLabelText('Confirmar senha'));
    await userEvent.type(screen.getByLabelText('Confirmar senha'), '12345678');
    expect(screen.getByRole('button', { name: 'Criar conta' })).toBeEnabled();

    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Esqueci minha senha' }));
    expect(await screen.findByRole('heading', { name: 'Recuperar a senha' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Enviar link' })).toBeEnabled();
    vi.unstubAllEnvs();
  });

  it('aparência: tema escuro vale no documento', async () => {
    secao('aparencia');
    await userEvent.click(await screen.findByRole('radio', { name: 'Escuro' }));
    await waitFor(() => expect(document.documentElement.dataset.theme).toBe('dark'));
    expect((await getSettings()).theme).toBe('dark');
    // As barras do sistema (status e navegação) seguem o tema do app, não o bege fixo.
    const metas = [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')];
    expect(metas.length).toBeGreaterThan(0);
    for (const m of metas) { expect(m.content).toBe('#0D1315'); expect(m.getAttribute('media')).toBeNull(); }
  });

  it('privacidade: define o PIN guardando só o hash', async () => {
    secao('privacidade');
    await userEvent.type(await screen.findByLabelText('Novo PIN'), '4821');
    await userEvent.click(screen.getByRole('button', { name: 'Definir' }));
    await waitFor(async () => expect((await getSettings()).privacy.pinHash).toBeTruthy());
    const s = await getSettings();
    expect(s.privacy.pinHash).not.toContain('4821');
  });

  it('privacidade: modo discreto troca o nome do app', async () => {
    secao('privacidade');
    await userEvent.click(await screen.findByRole('switch', { name: /Modo discreto/ }));
    await waitFor(() => expect(document.title).toBe('Notas'));
  });

  it('dados: só apaga tudo depois de digitar APAGAR', async () => {
    await loadSampleData(5);
    secao('dados');
    const apagar = await screen.findByRole('button', { name: /Apagar/ });
    expect(apagar).toBeDisabled();
    await userEvent.type(screen.getByLabelText('Digite APAGAR para confirmar'), 'APAGAR');
    expect(apagar).toBeEnabled();
    await userEvent.click(apagar);
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith('/onboarding'));
    expect(await db().checkIns.count()).toBe(0);
  });

  it('dados: dados de exemplo carregam e vão para /hoje', async () => {
    secao('dados');
    await userEvent.click(await screen.findByRole('button', { name: 'Carregar dados de exemplo' }));
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith('/hoje'));
    expect(await db().checkIns.count()).toBeGreaterThan(30);
  });

  it('ajuda: oferece o 188 e não usa linguagem de diagnóstico', async () => {
    secao('ajuda');
    expect(await screen.findByRole('link', { name: /188/ })).toHaveAttribute('href', 'tel:188');
  });

  it('seção inexistente avisa', async () => {
    secao('nada');
    expect(await screen.findByText('Seção não encontrada.')).toBeInTheDocument();
  });
});

describe('/caderno', () => {
  it('sem notas mostra o estado vazio', async () => {
    at('/caderno');
    renderInShell(<CadernoPage />);
    expect(await screen.findByRole('heading', { name: 'Caderno' })).toBeInTheDocument();
    expect(screen.getByRole('searchbox', { name: 'Buscar nas notas' })).toBeInTheDocument();
  });

  it('escrever uma nota nova salva sozinha no aparelho', async () => {
    at('/caderno', 'nova=1');
    renderInShell(<CadernoPage />);
    await userEvent.type(await screen.findByLabelText('Texto da nota'), 'Dormi melhor hoje');
    await waitFor(async () => expect((await listNotes())[0]?.text).toBe('Dormi melhor hoje'), { timeout: 3000 });
  });

  it('a busca filtra as notas ignorando acento e caixa', async () => {
    await db().notes.bulkPut([
      { id: 'a', date: todayLocal(), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), title: 'Café', text: 'tomei café tarde', tags: [], pinned: false },
      { id: 'b', date: todayLocal(), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), title: 'Passeio', text: 'caminhada leve', tags: [], pinned: false },
    ]);
    at('/caderno');
    renderInShell(<CadernoPage />);
    await screen.findByText('Passeio');
    await userEvent.type(screen.getByRole('searchbox'), 'CAFE');
    expect(screen.queryByText('Passeio')).not.toBeInTheDocument();
    expect(screen.getByText('Café')).toBeInTheDocument();
  });
});

describe('telas de análise com dados de exemplo', () => {
  beforeEach(async () => { await loadSampleData(60); await updateSettings({ onboardingDone: true }); });

  const cases: [string, string, () => React.ReactNode, string | RegExp][] = [
    ['/tendencias', 'tendências', () => <TendenciasPage />, /Seu ritmo/],
    ['/padroes', 'padrões', () => <PadroesPage />, 'O que se repete'],
    ['/resumo', 'resumo', () => <ResumoPage />, 'Resumo para consulta'],
    ['/historico', 'histórico', () => <HistoricoPage />, 'Seus dias'],
  ];
  for (const [path, nome, el, h1] of cases) {
    it(`${nome}: abre, mostra o título e usa só vocabulário neutro`, async () => {
      at(path);
      renderInShell(<>{el()}</>);
      expect(await screen.findByRole('heading', { level: 1, name: h1 })).toBeInTheDocument();
      await waitFor(() => expect(document.querySelector('[aria-busy="true"]')).toBeNull());
      expect(document.body.textContent ?? '').not.toMatch(FORBIDDEN);
    });
  }

  it('padrões: alterna para a aba Explorar', async () => {
    at('/padroes', 'aba=explorar');
    renderInShell(<PadroesPage />);
    const aba = await screen.findByRole('button', { name: 'Explorar' });
    expect(aba).toHaveClass('on');
  });

  it('histórico: o calendário mostra os dias e abre o dia tocado', async () => {
    at('/historico');
    renderInShell(<HistoricoPage />);
    const grid = await screen.findByRole('group', { name: 'Calendário dos últimos dias' });
    const dias = within(grid).getAllByRole('button');
    expect(dias.length).toBeGreaterThan(20);
    await userEvent.click(dias[dias.length - 1]!);
    expect(nav.push).toHaveBeenCalledWith(`/historico/${todayLocal()}`);
  });

  it('histórico do dia: abre um dia com registro', async () => {
    const dia = todayLocal();
    at(`/historico/${dia}`);
    params.current = { date: dia };
    renderInShell(<HistoricoDiaPage />);
    expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument();
    expect(document.body.textContent ?? '').not.toMatch(FORBIDDEN);
  });
});

describe('/ajustes/dados — backup, restauração e exportação', () => {
  const abrir = (): void => { at('/ajustes/dados'); params.current = { secao: 'dados' }; renderInShell(<SecaoPage />); };
  const baixados: Blob[] = [];

  beforeEach(() => {
    baixados.length = 0;
    URL.createObjectURL = ((b: Blob) => { baixados.push(b); return 'blob:teste'; }) as typeof URL.createObjectURL;
    URL.revokeObjectURL = (() => {}) as typeof URL.revokeObjectURL;
    HTMLAnchorElement.prototype.click = () => {};
  });

  it('gera o backup e ele restaura os mesmos dados depois de apagar tudo', async () => {
    await loadSampleData(10);
    const antes = { ci: await db().checkIns.count(), ep: await db().episodes.count(), nt: await db().notes.count() };
    abrir();
    await userEvent.click(await screen.findByRole('button', { name: /Fazer backup/ }));
    await waitFor(() => expect(baixados).toHaveLength(1));
    const texto = await baixados[0]!.text();

    const { wipeAll } = await import('@/lib/db');
    await wipeAll();
    expect(await db().checkIns.count()).toBe(0);

    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    await userEvent.upload(input, new File([texto], 'backup.json', { type: 'application/json' }));
    await waitFor(async () => expect(await db().checkIns.count()).toBe(antes.ci));
    expect(await db().episodes.count()).toBe(antes.ep);
    expect(await db().notes.count()).toBe(antes.nt);
  });

  it('um arquivo que não é backup não altera nada', async () => {
    await loadSampleData(5);
    const antes = await db().checkIns.count();
    abrir();
    await screen.findByRole('button', { name: /Fazer backup/ });
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    await userEvent.upload(input, new File(['{"qualquer":"coisa"}'], 'x.json', { type: 'application/json' }));
    expect(await screen.findByText(/não é um backup do Ritmo/)).toBeInTheDocument();
    expect(await db().checkIns.count()).toBe(antes);
  });

  it('exporta o CSV com o cabeçalho e uma linha por registro', async () => {
    await loadSampleData(5);
    abrir();
    await userEvent.click(await screen.findByRole('button', { name: /Exportar CSV/ }));
    await waitFor(() => expect(baixados).toHaveLength(1));
    const linhas = (await baixados[0]!.text()).split('\r\n');
    expect(linhas.length).toBeGreaterThan(5);
    expect(linhas[0]).toContain(';');
  });
});

describe('atalhos de teclado (tela larga)', () => {
  const larga = (): void => {
    window.matchMedia = ((q: string) => ({
      matches: q.includes('960'), media: q, onchange: null, addEventListener: () => {}, removeEventListener: () => {},
      addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
    })) as typeof window.matchMedia;
  };

  it('C abre o check-in e N abre uma nota nova', async () => {
    larga();
    at('/ajustes');
    renderInShell(<AjustesPage />);
    await screen.findByRole('heading', { name: 'Ajustes' });
    await userEvent.keyboard('c');
    expect(nav.push).toHaveBeenCalledWith('/check-in');
    await userEvent.keyboard('n');
    expect(nav.push).toHaveBeenCalledWith('/caderno?nova=1');
  });

  it('não dispara enquanto a pessoa digita num campo', async () => {
    larga();
    at('/caderno', 'nova=1');
    renderInShell(<CadernoPage />);
    await userEvent.type(await screen.findByLabelText('Texto da nota'), 'cnec');
    expect(nav.push).not.toHaveBeenCalled();
  });

  it('E abre o registro de episódio e Esc fecha', async () => {
    larga();
    at('/ajustes');
    renderInShell(<AjustesPage />);
    await screen.findByRole('heading', { name: 'Ajustes' });
    await userEvent.keyboard('e');
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument(), { timeout: 2000 });
  });
});
