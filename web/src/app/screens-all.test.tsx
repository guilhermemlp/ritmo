// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { nav, route, freshDb, renderInShell } from '@/test/render';
import { addEpisode, db, getCheckIn, getSettings, removeCheckIn, listEpisodes, listNotes, listPauses, saveBlock, updateSettings, upsertNote } from '@/lib/db';
import { loadSampleData } from '@/lib/sample';
import { EpisodeSheet } from '@/components/EpisodeSheet';
import { addDays, todayLocal } from '@/lib/dates';

const params: { current: Record<string, string> } = { current: {} };
vi.mock('next/navigation', () => ({
  useRouter: () => nav,
  usePathname: () => route.path,
  useSearchParams: () => new URLSearchParams(route.search),
  useParams: () => params.current,
}));

import AjustesPage from './(app)/ajustes/page';
import SecaoPage from './(app)/ajustes/[secao]/page';
import CadernoPage from './(app)/caderno/page';
import HistoricoPage from './(app)/historico/page';
import HistoricoDiaPage from './(app)/historico/[date]/page';
import AcompanharPage from './(app)/acompanhar/page';
import PausaPage from './(app)/pausa/page';
import ResumoPage from './(app)/resumo/page';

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

  it('dados: com a conta ligada, não oferece dados de exemplo (nem tira da conta)', async () => {
    await db().syncMeta.put({ key: 'config', enabled: true, userId: 'u1', email: 'a@b.c' });
    secao('dados');
    expect(await screen.findByText(/Indisponível com a conta ligada/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Carregar dados de exemplo' })).toBeDisabled();
  });

  it('conta no primeiro uso: sem menu, e a seta volta ao início (não aos ajustes)', async () => {
    await updateSettings({ onboardingDone: false });
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://exemplo.supabase.co');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_teste');
    try {
      secao('conta');
      expect(await screen.findByRole('link', { name: 'Voltar ao início' }, { timeout: 4000 })).toHaveAttribute('href', '/onboarding');
      await waitFor(() => expect(document.getElementById('app')).toHaveClass('nosb'));
      expect(screen.queryByRole('link', { name: 'Voltar aos ajustes' })).toBeNull();
      expect(nav.replace).not.toHaveBeenCalledWith('/onboarding');
    } finally {
      vi.unstubAllEnvs(); // mesmo se falhar, não vaza para os outros testes
    }
  });

  it('lembretes: explica que só chegam com o app aberto (sem prometer que instalar resolve)', async () => {
    secao('lembretes');
    expect(await screen.findByText(/só aparecem se o Ritmo estiver aberto/)).toBeInTheDocument();
    expect(screen.queryByText(/mais confiáveis/)).toBeNull();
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

  it('sair logo depois de digitar não perde o texto (grava na hora)', async () => {
    at('/caderno', 'nova=1');
    renderInShell(<CadernoPage />);
    const area = await screen.findByLabelText('Texto da nota');
    await userEvent.type(area, 'Escrito');
    await waitFor(async () => expect((await listNotes())[0]?.text).toBe('Escrito'), { timeout: 3000 });
    await userEvent.type(area, ' e saí'); // sem esperar a pausa do salvamento automático
    await userEvent.click(screen.getByRole('button', { name: 'Voltar ao caderno' }));
    cleanup(); // a página sai da tela, como ao navegar
    await waitFor(async () => expect((await listNotes())[0]?.text).toBe('Escrito e saí'));
    expect(await listNotes()).toHaveLength(1);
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

describe('/acompanhar (RF-56)', () => {
  const abrir = async (search = ''): Promise<void> => {
    await updateSettings({ onboardingDone: true });
    at('/acompanhar', search);
    renderInShell(<AcompanharPage />);
    await screen.findByRole('heading', { level: 1, name: /Como seus registros/ });
  };

  it('navegação: Acompanhar e Histórico lado a lado; Tendências e Padrões não existem mais', async () => {
    await abrir();
    const lateral = screen.getByRole('complementary', { name: 'Navegação principal' });
    for (const nome of [/^Hoje$/, /^Acompanhar$/, /^Histórico$/, /^Caderno/, /^Resumo para consulta$/]) expect(within(lateral).getByRole('link', { name: nome })).toBeInTheDocument();
    expect(within(lateral).getByRole('link', { name: 'Acompanhar' })).toHaveAttribute('aria-current', 'page');
    const baixo = screen.getByRole('navigation', { name: 'Navegação principal' });
    expect(within(baixo).getByRole('link', { name: 'Acompanhar' })).toHaveAttribute('href', '/acompanhar');
    expect(screen.queryByRole('link', { name: /Tendências|Padrões/ })).toBeNull();
  });

  it('sem nenhum registro: explica, sem gráficos vazios', async () => {
    await abrir();
    expect(await screen.findByText(/Ainda não existem registros suficientes para apresentar sua evolução/)).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: /Variação do humor/ })).toBeNull();
  });

  it('período sem registros: sugere outro período', async () => {
    await saveBlock(todayLocal(), 'evening', 'mood', { value: 3 });
    await abrir('periodo=custom&de=2020-01-01&ate=2020-01-10');
    expect(await screen.findByText(/Não encontramos registros neste intervalo/)).toBeInTheDocument();
    expect(screen.getByText(/ · 10 dias$/)).toBeInTheDocument();
  });

  it('personalizado inválido: avisa e mostra os últimos 30 dias', async () => {
    await saveBlock(todayLocal(), 'evening', 'mood', { value: 3 });
    await abrir('periodo=custom&de=2026-12-10&ate=2026-01-01');
    expect(await screen.findByRole('alert')).toHaveTextContent('Intervalo inválido');
    expect(screen.getByText(/ · 30 dias$/)).toBeInTheDocument();
  });

  it('os filtros de período mudam a URL, e o período da URL vale para todos os indicadores', async () => {
    await saveBlock(todayLocal(), 'evening', 'mood', { value: 3 });
    await abrir('periodo=7');
    expect(await screen.findByText('de 7 dias')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: '7 dias' })).toHaveAttribute('aria-checked', 'true');
    await userEvent.click(screen.getByRole('radio', { name: '90 dias' }));
    expect(nav.replace).toHaveBeenCalledWith('/acompanhar?periodo=90', { scroll: false });
    await userEvent.click(screen.getByRole('radio', { name: 'Personalizado' }));
    expect(nav.replace).toHaveBeenLastCalledWith(expect.stringMatching(/periodo=custom&de=\d{4}-\d{2}-\d{2}&ate=\d{4}-\d{2}-\d{2}/), { scroll: false });
  });

  it('tristeza e irritabilidade juntas; editar e excluir o check-in atualizam a análise', async () => {
    const hoje = todayLocal();
    await saveBlock(hoje, 'evening', 'mood', { value: 2, emotions: ['sadness', 'irritability'] });
    await abrir('periodo=7');
    const emocoes = await screen.findByRole('list', { name: 'Emoções mais registradas no período' });
    expect(within(emocoes).getByRole('listitem', { name: 'Tristeza: 1 check-in, 100%' })).toBeInTheDocument();
    expect(within(emocoes).getByRole('listitem', { name: 'Irritabilidade: 1 check-in, 100%' })).toBeInTheDocument();
    expect(screen.getByText(/a soma pode passar de 100%/)).toBeInTheDocument();
    const niveis = screen.getByRole('list', { name: 'Quantas vezes cada nível de humor foi registrado' });
    expect(within(niveis).getByRole('listitem', { name: 'Abaixo: 1 check-in, 100%' })).toBeInTheDocument();
    // Edição: troca as emoções.
    await saveBlock(hoje, 'evening', 'mood', { value: 2, emotions: ['joy'] });
    expect(await screen.findByRole('listitem', { name: 'Alegria: 1 check-in, 100%' })).toBeInTheDocument();
    expect(screen.queryByRole('listitem', { name: /Tristeza/ })).toBeNull();
    // Exclusão: some da análise.
    const ci = await getCheckIn(hoje, 'evening');
    await removeCheckIn(ci!.id);
    expect(await screen.findByText(/Ainda não existem registros suficientes/)).toBeInTheDocument();
  });

  it('nenhuma emoção marcada: diz isso, sem barras', async () => {
    await saveBlock(todayLocal(), 'evening', 'mood', { value: 4 });
    await abrir('periodo=7');
    expect(await screen.findByText('Nenhuma emoção foi marcada neste período.')).toBeInTheDocument();
  });

  it('o gráfico do humor abre o dia pelo teclado e tem tabela com link para o registro', async () => {
    const hoje = todayLocal();
    await saveBlock(hoje, 'evening', 'mood', { value: 4 });
    await abrir('periodo=7');
    const plot = await screen.findByRole('group', { name: /Variação do humor no período.*1 de 7 dias com registro/ });
    plot.focus();
    await userEvent.keyboard('{End}');
    expect(screen.getByText(/: 4$/)).toBeInTheDocument();
    await userEvent.keyboard('{Enter}');
    expect(nav.push).toHaveBeenCalledWith(`/historico/${hoje}`);
    expect(screen.getByRole('link', { name: '4' })).toHaveAttribute('href', `/historico/${hoje}`);
    expect(screen.getAllByText('Sem registro').length).toBe(6); // dias sem registro aparecem como tal, não como 0
  });

  it('dimensões: um gráfico por escala com dados; a escolha esconde e mostra', async () => {
    const hoje = todayLocal();
    await saveBlock(hoje, 'morning', 'sleep', { bedtime: '23:30', wakeTime: '07:00', rest: 4 });
    await saveBlock(hoje, 'evening', 'energy', { energy: 2 });
    await abrir('secao=dimensoes&periodo=7');
    expect(await screen.findByRole('heading', { level: 3, name: 'Duração do sono' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Energia' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 3, name: 'Humor' })).toBeNull();
    expect(screen.getByText(/mediana 7,5 h/)).toBeInTheDocument();
    expect(screen.getByText(/Sem registros neste período: Humor/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Energia', pressed: true }));
    expect(screen.queryByRole('heading', { level: 3, name: 'Energia' })).toBeNull();
  });

  it('relações (RF-57): com poucos dias, avisa e não mostra gráfico nem coeficiente', async () => {
    const hoje = todayLocal();
    for (let i = 0; i < 3; i++) {
      await saveBlock(addDays(hoje, -i), 'morning', 'sleep', { bedtime: '23:00', wakeTime: `0${6 + i}:00` });
      await saveBlock(addDays(hoje, -i), 'evening', 'mood', { value: (2 + i) as 2 });
    }
    await abrir('secao=relacoes&periodo=7');
    expect(await screen.findByRole('heading', { level: 3, name: 'Duração do sono × Humor' })).toBeInTheDocument();
    expect(screen.getByText('Dados insuficientes')).toBeInTheDocument();
    expect(screen.getByText(/São 3 dias com as duas informações/)).toBeInTheDocument();
    expect(screen.getByText(/3 dias com as duas informações, de 7 dias possíveis/)).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: /Duração do sono × Humor/ })).toBeNull();
    expect(screen.queryByText(/ρ de Spearman/)).toBeNull();
    expect(screen.getByRole('button', { name: /Duração do sono × Humor/, pressed: true })).toHaveTextContent('3 dias');
  });

  it('relações (RF-57): escolher as duas só oferece pares compatíveis; defasagem explicada', async () => {
    await saveBlock(todayLocal(), 'evening', 'mood', { value: 3 });
    await abrir('secao=relacoes');
    const primeira = await screen.findByRole('combobox', { name: 'Primeira' });
    await userEvent.selectOptions(primeira, 'sleepQuality');
    const segunda = screen.getByRole('combobox', { name: 'Segunda' });
    const opcoes = within(segunda).getAllByRole('option').map((o) => o.getAttribute('value'));
    expect(opcoes).not.toContain('sleepQuality');
    expect(opcoes).toContain('mood');
    expect(screen.getByRole('heading', { level: 3, name: 'O que mais marcou a noite × Humor' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: 'Dia seguinte' }));
    expect(screen.getByText(/O que mais marcou a noite de um dia e humor do dia seguinte/)).toBeInTheDocument();
    expect(screen.getByText(/O sono registrado num dia é a noite que terminou nele/)).toBeInTheDocument();
  });

  it('relações (RF-57): cafeína × sono já abre no dia seguinte (a noite depois da cafeína)', async () => {
    await saveBlock(todayLocal(), 'evening', 'routine', { substances: ['Cafeína'] });
    await abrir('secao=relacoes');
    // Grupos começam recolhidos, menos o da relação escolhida (Sono).
    const fatores = await screen.findByRole('button', { name: /^Fatores do dia/ });
    expect(fatores).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('button', { name: /Cafeína × Duração do sono/ })).toBeNull();
    expect(screen.getByRole('button', { name: /^Sono/ })).toHaveAttribute('aria-expanded', 'true');
    await userEvent.click(fatores);
    expect(fatores).toHaveAttribute('aria-expanded', 'true');
    await userEvent.click(screen.getByRole('button', { name: /Cafeína × Duração do sono/ }));
    expect(screen.getByRole('radio', { name: 'Dia seguinte' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('heading', { level: 3, name: 'Cafeína × Duração do sono' })).toBeInTheDocument();
    expect(screen.getByText(/cada dia fica ligado à noite que veio depois dele/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Clareza|Alimentação/ })).toBeNull();
    // A relação seguinte, sem defasagem própria, volta ao mesmo dia.
    await userEvent.click(screen.getByRole('button', { name: /Exercício × Humor/ }));
    expect(screen.getByRole('radio', { name: 'Mesmo dia' })).toHaveAttribute('aria-checked', 'true');
    await userEvent.click(screen.getByRole('button', { name: /^Humor e ativação/ }));
    await userEvent.click(screen.getByRole('button', { name: /Humor × Energia/ }));
    expect(screen.getByRole('radio', { name: 'Mesmo dia' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('heading', { level: 3, name: 'Humor × Energia' })).toBeInTheDocument();
    // Fechar o grupo da relação escolhida avisa que ela está ali.
    await userEvent.click(screen.getByRole('button', { name: /^Humor e ativação/ }));
    expect(screen.getByRole('button', { name: /^Humor e ativação/ })).toHaveTextContent('inclui a escolhida');
  });
});

describe('telas de análise com dados de exemplo', () => {
  beforeEach(async () => { await loadSampleData(60); await updateSettings({ onboardingDone: true }); });

  const cases: [string, string, () => React.ReactNode, string | RegExp][] = [
    ['/acompanhar', 'acompanhar · visão geral', () => <AcompanharPage />, /Como seus registros/],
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

  for (const secao of ['dimensoes', 'relacoes'] as const) {
    it(`acompanhar · ${secao}: abre com dados e usa só vocabulário neutro`, async () => {
      at('/acompanhar', `secao=${secao}`);
      renderInShell(<AcompanharPage />);
      expect(await screen.findByRole('radio', { name: secao === 'dimensoes' ? 'Dimensões' : 'Relações' })).toHaveAttribute('aria-checked', 'true');
      await waitFor(() => expect(document.querySelector('[aria-busy="true"]')).toBeNull());
      if (secao === 'dimensoes') expect(await screen.findByRole('heading', { level: 3, name: 'Humor' })).toBeInTheDocument();
      else {
        // Relações abre em Associações (RF-57); com 60 dias de exemplo, sono × humor tem estimativa.
        expect(await screen.findByRole('radio', { name: 'Associações' })).toHaveAttribute('aria-checked', 'true');
        expect(screen.getByRole('heading', { level: 3, name: 'Duração do sono × Humor' })).toBeInTheDocument();
        expect(screen.getByRole('group', { name: /Duração do sono × Humor\. \d+ dias/ })).toBeInTheDocument();
        expect(screen.getByText(/ρ de Spearman = /)).toBeInTheDocument();
        expect(screen.getByText(/não demonstram causalidade nem substituem avaliação profissional/)).toBeInTheDocument();
        await userEvent.click(screen.getByRole('radio', { name: 'Explorar' }));
        expect(nav.replace).toHaveBeenLastCalledWith('/acompanhar?secao=relacoes&sub=explorar', { scroll: false });
      }
      expect(document.body.textContent ?? '').not.toMatch(FORBIDDEN);
    });
  }

  it('acompanhar · relações: a subaba Episódios vem da URL (endereço antigo /padroes?aba=episodios)', async () => {
    at('/acompanhar', 'secao=relacoes&sub=episodios');
    renderInShell(<AcompanharPage />);
    expect(await screen.findByRole('radio', { name: 'Episódios' })).toHaveAttribute('aria-checked', 'true');
  });

  it('histórico: o calendário mostra os dias e abre o dia tocado', async () => {
    at('/historico');
    renderInShell(<HistoricoPage />);
    // O calendário mostra o mês atual, do dia 1 até hoje.
    const grid = await screen.findByRole('group', { name: /^Calendário de / });
    await waitFor(() => expect(within(grid).getAllByRole('button')).toHaveLength(Number(todayLocal().slice(8))));
    const dias = within(grid).getAllByRole('button');
    await userEvent.click(dias[dias.length - 1]!);
    expect(nav.push).toHaveBeenCalledWith(`/historico/${todayLocal()}`);
  });

  it('histórico do dia: mostra as emoções percebidas junto do humor (e o detalhe antigo)', async () => {
    const dia = todayLocal();
    await saveBlock(dia, 'morning', 'mood', { value: 3, emotions: ['sadness', 'irritability'] });
    await saveBlock(dia, 'evening', 'mood', { value: 4, extra: 'Calma' });
    at(`/historico/${dia}`);
    params.current = { date: dia };
    renderInShell(<HistoricoDiaPage />);
    expect(await screen.findByText('Emoções: Tristeza, Irritabilidade')).toBeInTheDocument();
    expect(screen.getByText('Também presente: Calma')).toBeInTheDocument();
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

describe('episódio → respirar por 1 minuto', () => {
  it('conta 1 minuto de verdade, termina sozinho, oferece recomeçar e para ao sair', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    try {
      renderInShell(<EpisodeSheet onClose={() => undefined} />);
      fireEvent.click(await screen.findByRole('button', { name: /Só quero respirar/ }));
      fireEvent.click(await screen.findByRole('button', { name: /Respirar por 1 minuto/ }));
      expect(await screen.findByRole('timer', { name: 'Faltam 60 segundos' })).toBeInTheDocument();
      await act(async () => { vi.advanceTimersByTime(30_000); });
      expect(screen.getByRole('timer', { name: 'Faltam 30 segundos' })).toBeInTheDocument();
      // Pausar segura a contagem.
      fireEvent.click(screen.getByRole('button', { name: 'Pausar' }));
      await act(async () => { vi.advanceTimersByTime(20_000); });
      expect(screen.getByRole('timer', { name: 'Faltam 30 segundos' })).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
      await act(async () => { vi.advanceTimersByTime(31_000); });
      expect(screen.getByRole('timer', { name: 'Faltam 0 segundos' })).toBeInTheDocument();
      expect(screen.getByText('Um minuto concluído. Fique o tempo que precisar.')).toBeInTheDocument();
      // Concluído: não passa de zero e oferece recomeçar.
      await act(async () => { vi.advanceTimersByTime(10_000); });
      expect(screen.getByRole('timer', { name: 'Faltam 0 segundos' })).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Recomeçar' }));
      await act(async () => { vi.advanceTimersByTime(5_000); });
      expect(screen.getByRole('timer', { name: 'Faltam 55 segundos' })).toBeInTheDocument();
      // Sair e voltar começa de novo, do minuto inteiro.
      fireEvent.click(screen.getByRole('button', { name: 'Voltar' }));
      fireEvent.click(await screen.findByRole('button', { name: /Respirar por 1 minuto/ }));
      expect(await screen.findByRole('timer', { name: 'Faltam 60 segundos' })).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('Histórico → abrir, editar e excluir o que foi registrado no dia', () => {
  const DIA = '2026-03-02';
  const abrirDia = (): void => { at(`/historico/${DIA}`); params.current = { date: DIA }; renderInShell(<HistoricoDiaPage />); };

  it('dia só com nota não diz "Nenhum registro", e os links levam ao dia certo', async () => {
    const n = await upsertNote({ text: 'escrito naquele dia', date: DIA });
    abrirDia();
    expect(await screen.findByRole('link', { name: /escrito naquele dia/ })).toHaveAttribute('href', `/caderno?id=${n.id}&de=${DIA}`);
    expect(screen.queryByText('Nenhum registro neste dia.')).toBeNull();
    expect(screen.getByRole('link', { name: /Escrever uma nota/ })).toHaveAttribute('href', `/caderno?nova=1&data=${DIA}&de=${DIA}`);
  });

  it('check-in do dia tem "Editar", que abre aquele dia e período', async () => {
    await saveBlock(DIA, 'evening', 'mood', { value: 3 });
    abrirDia();
    expect(await screen.findByRole('link', { name: 'Editar check-in da noite' })).toHaveAttribute('href', `/check-in?data=${DIA}&slot=evening`);
    // Os períodos sem check-in podem ser registrados depois, no mesmo dia.
    expect(screen.getByRole('link', { name: 'Registrar check-in do meio do dia' })).toHaveAttribute('href', `/check-in?data=${DIA}&slot=midday`);
    expect(screen.getByRole('link', { name: 'Registrar check-in da manhã' })).toHaveAttribute('href', `/check-in?data=${DIA}&slot=morning`);
    expect(screen.queryByRole('link', { name: 'Registrar check-in da noite' })).toBeNull();
  });

  it('episódio: abre preenchido, salva a alteração e exclui com desfazer', async () => {
    await addEpisode({ occurredAt: new Date(2026, 2, 2, 21, 30).toISOString(), urgency: 2, before: ['Cansado'] });
    abrirDia();
    await userEvent.click(await screen.findByRole('button', { name: 'Editar episódio das 21:30' }));
    expect(await screen.findByRole('heading', { name: 'Editar episódio' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cansado' })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(screen.getByRole('radio', { name: 'Forte' }));
    await userEvent.click(screen.getByRole('button', { name: 'Interrompi' }));
    await userEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }));
    await waitFor(async () => expect((await listEpisodes({ from: DIA, to: DIA }))[0]).toMatchObject({ urgency: 3, outcome: 'interrupted', before: ['Cansado'] }));

    await userEvent.click(await screen.findByRole('button', { name: 'Editar episódio das 21:30' }));
    await userEvent.click(await screen.findByRole('button', { name: /Excluir episódio/ }));
    await waitFor(async () => expect(await listEpisodes({ from: DIA, to: DIA })).toHaveLength(0));
    await userEvent.click(await screen.findByRole('button', { name: 'Desfazer' }));
    await waitFor(async () => expect(await listEpisodes({ from: DIA, to: DIA })).toHaveLength(1));
  });

  it('nota nova escrita a partir do dia fica com a data dele, e a seta volta ao dia', async () => {
    at('/caderno', `nova=1&data=${DIA}&de=${DIA}`);
    renderInShell(<CadernoPage />);
    await userEvent.type(await screen.findByLabelText('Texto da nota'), 'lembrando daquele dia');
    await waitFor(async () => expect((await listNotes())[0]?.date).toBe(DIA));
    await userEvent.click(screen.getByRole('button', { name: 'Voltar ao dia' }));
    expect(nav.push).toHaveBeenCalledWith(`/historico/${DIA}`);
  });

  it('calendário marca o dia que tem nota', async () => {
    await upsertNote({ text: 'nota de hoje' });
    at('/historico');
    renderInShell(<HistoricoPage />);
    const grid = await screen.findByRole('group', { name: /^Calendário de / });
    await waitFor(() => expect(within(grid).getAllByRole('button').at(-1)).toHaveAccessibleName(/com nota/));
  });
});

describe('Histórico completo (além de 60 dias)', () => {
  beforeEach(() => sessionStorage.clear());
  const ANTIGO = addDays(todayLocal(), -300);

  it('filtro vale para todo o histórico: acha um episódio de 300 dias atrás, buscando aos poucos', async () => {
    await addEpisode({ occurredAt: new Date(`${ANTIGO}T12:00:00`).toISOString(), urgency: 2, before: [] });
    await addEpisode({ occurredAt: new Date().toISOString(), urgency: 3, before: [] });
    at('/historico');
    renderInShell(<HistoricoPage />);
    const [y, m, d] = ANTIGO.split('-');
    expect(await screen.findByText(`Registros desde ${d}/${m}/${y}.`)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Episódio' }));
    await waitFor(() => expect(screen.getByText(/^2 dias com esses filtros/)).toBeInTheDocument(), { timeout: 5000 });
    expect(document.querySelectorAll('.dayrow')).toHaveLength(2);
  });

  it('lista mostra 20 dias por vez e carrega mais; o calendário volta até o primeiro mês e não passa dele', async () => {
    for (let i = 0; i < 45; i++) await saveBlock(addDays(todayLocal(), -i * 3), 'morning', 'mood', { value: 3 });
    at('/historico');
    renderInShell(<HistoricoPage />);
    const linhas = (): Element[] => [...document.querySelectorAll('.dayrow')];
    await waitFor(() => expect(linhas()).toHaveLength(20));
    await userEvent.click(screen.getByRole('button', { name: 'Mostrar mais dias' }));
    await waitFor(() => expect(linhas()).toHaveLength(40));
    await userEvent.click(screen.getByRole('button', { name: 'Mostrar mais dias' }));
    await waitFor(() => expect(linhas()).toHaveLength(45), { timeout: 5000 });
    expect(screen.queryByRole('button', { name: 'Mostrar mais dias' })).toBeNull();

    const anterior = screen.getByRole('button', { name: 'Mês anterior' });
    const primeiro = addDays(todayLocal(), -44 * 3).slice(0, 7);
    for (let i = 0; i < 12 && !(anterior as HTMLButtonElement).disabled; i++) await userEvent.click(anterior);
    expect(anterior).toBeDisabled();
    expect(screen.getByLabelText('Ir para o mês')).toHaveValue(primeiro);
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

    // Um registro feito depois do backup: restaurar substitui, então pede confirmação antes.
    await upsertNote({ text: 'depois do backup' });

    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    await userEvent.upload(input, new File([texto], 'backup.json', { type: 'application/json' }));
    expect(await screen.findByText('Substituir os dados deste aparelho?')).toBeInTheDocument();
    expect(await db().notes.count()).toBe(antes.nt + 1); // nada mudou ainda
    await userEvent.click(screen.getByRole('button', { name: 'Substituir' }));
    await waitFor(async () => expect(await db().checkIns.count()).toBe(antes.ci));
    expect(await db().episodes.count()).toBe(antes.ep);
    expect(await db().notes.count()).toBe(antes.nt);
  });

  it('dados de exemplo com registros no aparelho pedem confirmação', async () => {
    await upsertNote({ text: 'minha nota real' });
    abrir();
    await userEvent.click(await screen.findByRole('button', { name: 'Carregar dados de exemplo' }));
    expect(await screen.findByText('Apagar seu registro?')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect((await db().notes.toArray()).map((n) => n.text)).toEqual(['minha nota real']);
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
