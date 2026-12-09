// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { nav, route, freshDb, renderInShell } from '@/test/render';
import { getCheckIn, updateSettings } from '@/lib/db';
import { todayLocal } from '@/lib/dates';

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

describe('/onboarding', () => {
  it('renderiza sem barra de navegação e sem erros', async () => {
    route.path = '/onboarding';
    renderInShell(<OnboardingPage />);
    expect(await screen.findByRole('heading')).toBeInTheDocument();
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });
});
