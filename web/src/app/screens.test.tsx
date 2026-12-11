// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { nav, route, freshDb, renderInShell } from '@/test/render';
import { completeCheckIn, getCheckIn, getSettings, saveBlock, updateSettings } from '@/lib/db';
import { todayLocal } from '@/lib/dates';
import { COPY } from '@/lib/copy/pt-BR';

vi.mock('next/navigation', () => ({
  useRouter: () => nav,
  usePathname: () => route.path,
  useSearchParams: () => new URLSearchParams(route.search),
}));

import HojePage from './(app)/hoje/page';
import CheckInPage from './(app)/check-in/page';
import OnboardingPage from './(app)/onboarding/page';

beforeEach(() => {
  vi.clearAllMocks();
  freshDb();
  sessionStorage.clear();
  route.path = '/hoje';
  route.search = '';
});

describe('primeiro uso', () => {
  it('leva ao onboarding quando ele ainda não foi concluído', async () => {
    renderInShell(<HojePage />);
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith('/onboarding'));
  });
});

describe('/hoje', () => {
  it('mostra o próximo check-in e leva ao fluxo certo', async () => {
    await updateSettings({ onboardingDone: true });
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 5, 10, 8, 0));
    renderInShell(<HojePage />);
    const start = await screen.findByRole('link', { name: 'Começar' });
    expect(start).toHaveAttribute('href', '/check-in?slot=morning');
    expect(screen.getByText('Check-in da manhã')).toBeInTheDocument();
    vi.useRealTimers();
  });

  it('à noite, o próximo é o check-in da noite', async () => {
    await updateSettings({ onboardingDone: true });
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 5, 10, 20, 0));
    renderInShell(<HojePage />);
    expect(await screen.findByRole('link', { name: 'Começar' })).toHaveAttribute('href', '/check-in?slot=evening');
    vi.useRealTimers();
  });
});

describe('logo do app', () => {
  it('leva ao início, na barra lateral e no topo da tela Hoje', async () => {
    await updateSettings({ onboardingDone: true });
    renderInShell(<HojePage />);
    await waitFor(() => expect(screen.getAllByRole('link', { name: 'Ritmo: ir para o início' })).toHaveLength(2));
    for (const l of screen.getAllByRole('link', { name: 'Ritmo: ir para o início' })) expect(l).toHaveAttribute('href', '/hoje');
  });

  it('no modo discreto, o topo da tela Hoje mostra o nome neutro', async () => {
    await updateSettings({ onboardingDone: true, privacy: { discreet: true } });
    renderInShell(<HojePage />);
    await waitFor(() => expect(screen.getAllByRole('link', { name: 'Notas: ir para o início' })).toHaveLength(2));
    expect(screen.queryByRole('link', { name: /Ritmo/ })).toBeNull();
  });
});

describe('/check-in', () => {
  it('abre o slot pedido na URL e grava a resposta no aparelho', async () => {
    await updateSettings({ onboardingDone: true });
    route.path = '/check-in';
    route.search = 'slot=midday';
    renderInShell(<CheckInPage />);
    const scale = await screen.findAllByRole('radio');
    expect(scale.length).toBeGreaterThanOrEqual(5);
    await userEvent.click(scale[3]!);
    await waitFor(async () => {
      const ci = await getCheckIn(todayLocal(), 'midday');
      expect(ci?.answers).toBeDefined();
      expect(ci?.answers).toEqual({ mood: { value: 4 } });
    });
  });
});

describe('/check-in — emoções no bloco Humor', () => {
  const abrir = async (): Promise<void> => {
    await updateSettings({ onboardingDone: true });
    route.path = '/check-in';
    route.search = 'slot=midday';
    renderInShell(<CheckInPage />);
    await screen.findByText('Quais emoções você percebeu?');
  };
  const chip = (nome: string): HTMLElement => screen.getByRole('button', { name: nome });
  const humor = async (): Promise<unknown> => (await getCheckIn(todayLocal(), 'midday'))?.answers.mood;

  it('tristeza e irritabilidade ao mesmo tempo, com o humor habitual', async () => {
    await abrir();
    await userEvent.click(screen.getAllByRole('radio', { name: 'Habitual' })[0]!);
    await waitFor(async () => expect(await humor()).toEqual({ value: 3 }));
    await userEvent.click(chip('Tristeza'));
    await waitFor(async () => expect(await humor()).toEqual({ value: 3, emotions: ['sadness'] }));
    await userEvent.click(chip('Irritabilidade'));
    await waitFor(async () => expect(await humor()).toEqual({ value: 3, emotions: ['sadness', 'irritability'] }));
    expect(chip('Tristeza')).toHaveAttribute('aria-pressed', 'true');
    expect(chip('Irritabilidade')).toHaveAttribute('aria-pressed', 'true');
  });

  it('combinações que parecem contraditórias são aceitas, e tirar uma emoção funciona', async () => {
    await abrir();
    for (const e of ['Entusiasmo', 'Ansiedade', 'Irritabilidade', 'Tranquilidade']) await userEvent.click(chip(e));
    await waitFor(async () => expect(await humor()).toEqual({ emotions: ['enthusiasm', 'anxiety', 'irritability', 'calm'] }));
    await userEvent.click(chip('Tranquilidade'));
    await waitFor(async () => expect(await humor()).toEqual({ emotions: ['enthusiasm', 'anxiety', 'irritability'] }));
  });

  it('humor sem nenhuma emoção conclui normalmente', async () => {
    await abrir();
    await userEvent.click(screen.getAllByRole('radio', { name: 'Acima' })[0]!);
    await userEvent.click(screen.getByRole('button', { name: COPY.checkIn.save }));
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith('/hoje'));
    const ci = await getCheckIn(todayLocal(), 'midday');
    expect(ci?.status).toBe('complete');
    expect(ci?.answers.mood).toEqual({ value: 4 });
  });

  it('registro antigo: o detalhe de escolha única continua visível e editável, sem virar emoção', async () => {
    await saveBlock(todayLocal(), 'midday', 'mood', { value: 2, extra: 'Euforia' });
    await abrir();
    expect(screen.getByRole('combobox', { name: /o que mais esteve presente/ })).toHaveValue('Euforia');
    expect(await humor()).toEqual({ value: 2, extra: 'Euforia' });
    await userEvent.click(chip('Tristeza'));
    await waitFor(async () => expect(await humor()).toEqual({ value: 2, extra: 'Euforia', emotions: ['sadness'] }));
  });

  it('modo completo: a escala de ansiedade explica que mede intensidade, e a emoção, presença', async () => {
    await updateSettings({ onboardingDone: true, mode: 'complete' });
    route.path = '/check-in';
    route.search = 'slot=midday';
    renderInShell(<CheckInPage />);
    await screen.findByText('Quais emoções você percebeu?');
    await userEvent.click(screen.getByRole('button', { name: /Energia e ativação/ }));
    expect(await screen.findByRole('radiogroup', { name: 'Intensidade da ansiedade' })).toBeInTheDocument();
    expect(screen.getByText(/Em Humor, marcar Ansiedade registra só que ela esteve presente/)).toBeInTheDocument();
  });

  it('registro novo não mostra o detalhe antigo de escolha única', async () => {
    await abrir();
    expect(screen.queryByRole('combobox', { name: /o que mais esteve presente/ })).toBeNull();
  });
});

describe('/check-in — dia passado, vindo do Histórico', () => {
  const DIA = '2026-03-02';
  const abrir = async (search: string): Promise<void> => {
    await updateSettings({ onboardingDone: true });
    route.path = '/check-in';
    route.search = search;
    renderInShell(<CheckInPage />);
    await screen.findAllByRole('radio');
  };

  it('edita o check-in daquele dia (não o de hoje), mantém o tempo original e volta ao dia', async () => {
    const c = await saveBlock(DIA, 'evening', 'mood', { value: 2 });
    await completeCheckIn(c.id, 50);
    await abrir(`data=${DIA}&slot=evening`);
    expect(screen.getByText(/Check-in da noite · 2 de março/)).toBeInTheDocument();
    await userEvent.click(screen.getAllByRole('radio', { name: 'Acima' })[0]!);
    await waitFor(async () => expect((await getCheckIn(DIA, 'evening'))?.answers.mood?.value).toBe(4));
    await userEvent.click(screen.getByRole('button', { name: COPY.checkIn.save }));
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith(`/historico/${DIA}`));
    expect((await getCheckIn(DIA, 'evening'))?.durationSec).toBe(50);
    expect(await getCheckIn(todayLocal(), 'evening')).toBeUndefined();
  });

  it('excluir o check-in do dia, com desfazer', async () => {
    await saveBlock(DIA, 'morning', 'mood', { value: 3 });
    await abrir(`data=${DIA}&slot=morning`);
    await userEvent.click(await screen.findByRole('button', { name: COPY.checkIn.remove }));
    await waitFor(async () => expect(await getCheckIn(DIA, 'morning')).toBeUndefined());
    expect(nav.push).toHaveBeenCalledWith(`/historico/${DIA}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Desfazer' }));
    await waitFor(async () => expect((await getCheckIn(DIA, 'morning'))?.answers.mood?.value).toBe(3));
  });

  it('data futura ou inválida vale como hoje', async () => {
    await abrir('data=2999-01-01&slot=midday');
    await userEvent.click(screen.getAllByRole('radio', { name: 'Abaixo' })[0]!);
    await waitFor(async () => expect((await getCheckIn(todayLocal(), 'midday'))?.answers.mood?.value).toBe(2));
    expect(screen.queryByRole('button', { name: COPY.checkIn.remove })).toBeInTheDocument();
  });
});

describe('/onboarding', () => {
  it('renderiza sem barra de navegação e sem erros', async () => {
    route.path = '/onboarding';
    renderInShell(<OnboardingPage />);
    expect(await screen.findByRole('heading')).toBeInTheDocument();
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });
});

describe('/onboarding — fluxo completo', () => {
  const abrir = (): void => { route.path = '/onboarding'; renderInShell(<OnboardingPage />); };

  it('percorre as 4 introduções, aceita a privacidade e conclui com o modo completo', async () => {
    abrir();
    for (const t of ['Um minuto por dia', 'Veja seu próprio ritmo', 'Os momentos difíceis também contam', 'Tudo fica com você']) {
      expect(await screen.findByRole('heading', { name: t })).toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: t === 'Tudo fica com você' ? 'Começar' : 'Continuar' }));
    }
    expect(await screen.findByRole('heading', { name: 'Seus dados, só seus' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Entendi e concordo' }));
    await userEvent.click(await screen.findByRole('button', { name: /Completo/ }));
    await userEvent.click(screen.getByRole('button', { name: /Ir para o/ }));
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith('/hoje'));
    const s = await getSettings();
    expect(s.onboardingDone).toBe(true);
    expect(s.mode).toBe('complete');
    expect(s.consentAt).toBeTruthy();
    expect(screen.queryByLabelText(/PIN/)).toBeNull();
  });

  it('volta da conta nova direto na privacidade', async () => {
    window.history.pushState({}, '', '/onboarding?etapa=privacidade');
    abrir();
    expect(await screen.findByRole('heading', { name: 'Seus dados, só seus' })).toBeInTheDocument();
    window.history.pushState({}, '', '/');
  });

  it('"Pular" vai direto à privacidade, que não dá para pular', async () => {
    abrir();
    await userEvent.click(await screen.findByRole('button', { name: 'Pular' }));
    expect(await screen.findByRole('heading', { name: 'Seus dados, só seus' })).toBeInTheDocument();
    expect((await getSettings()).onboardingDone).toBe(false);
  });
});

describe('/check-in — concluir', () => {
  it('salvar sem responder nada ainda conclui (nenhum bloco é obrigatório)', async () => {
    await updateSettings({ onboardingDone: true });
    route.path = '/check-in';
    route.search = 'slot=evening';
    renderInShell(<CheckInPage />);
    await screen.findAllByRole('radio');
    await userEvent.click(screen.getByRole('button', { name: COPY.checkIn.save }));
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith('/hoje'));
    expect((await getCheckIn(todayLocal(), 'evening'))?.status).toBe('complete');
  });

  it('responder e salvar deixa o registro concluído, e /hoje passa a mostrá-lo', async () => {
    await updateSettings({ onboardingDone: true });
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 5, 10, 20, 0));
    route.path = '/check-in';
    route.search = 'slot=evening';
    const { unmount } = renderInShell(<CheckInPage />);
    await userEvent.click((await screen.findAllByRole('radio'))[1]!);
    await userEvent.click(screen.getByRole('button', { name: COPY.checkIn.save }));
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith('/hoje'));
    expect((await getCheckIn(todayLocal(), 'evening'))?.status).toBe('complete');
    unmount();
    route.path = '/hoje'; route.search = '';
    renderInShell(<HojePage />);
    expect(await screen.findByText('Registro concluído.')).toBeInTheDocument();
    vi.useRealTimers();
  });
});
