// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Seg } from './ui';

function Periodo(): React.ReactNode {
  const [v, setV] = useState<7 | 30 | 60>(30);
  return <Seg label="Período" value={v} onChange={setV} options={[[7, 'Semana'], [30, 'Mês'], [60, '60 dias']] as const} />;
}

describe('Seg (grupo de opções)', () => {
  it('anuncia o grupo e a opção marcada', () => {
    render(<Periodo />);
    expect(screen.getByRole('radiogroup', { name: 'Período' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Mês' })).toHaveAttribute('aria-checked', 'true');
  });

  it('é uma parada só no Tab: apenas a opção marcada recebe foco', async () => {
    render(<><button>antes</button><Periodo /><button>depois</button></>);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'antes' }));
    await user.tab();
    expect(screen.getByRole('radio', { name: 'Mês' })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('button', { name: 'depois' })).toHaveFocus();
  });

  it('setas mudam a opção e o foco, dando a volta nas pontas', async () => {
    render(<Periodo />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('radio', { name: 'Mês' }));
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('radio', { name: '60 dias' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('radio', { name: '60 dias' })).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('radio', { name: 'Semana' })).toHaveFocus();
    await user.keyboard('{ArrowUp}{ArrowLeft}');
    expect(screen.getByRole('radio', { name: 'Mês' })).toHaveAttribute('aria-checked', 'true');
    await user.keyboard('{End}');
    expect(screen.getByRole('radio', { name: '60 dias' })).toHaveFocus();
    await user.keyboard('{Home}');
    expect(screen.getByRole('radio', { name: 'Semana' })).toHaveAttribute('aria-checked', 'true');
  });
});
