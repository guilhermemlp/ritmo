'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { Icon } from '@/components/ui';
import { useSettings } from '@/lib/hooks';
import { useSyncStatus } from '@/lib/sync/useSync';

export default function AjustesPage(): ReactNode {
  const { settings: s } = useSettings();
  const on = Object.values(s.optionalBlocks).filter(Boolean).length;
  const { config: sync } = useSyncStatus();
  const syncOn = !!sync?.enabled;
  const syncMail = sync?.email;
  const it = (href: string, icon: string, c: string, t: string, sub: string): ReactNode => (
    <Link className="li" href={`/ajustes/${href}`}><span className={`bub ${c}`}><Icon n={icon} s={20} /></span><span className="grow"><b>{t}</b><small>{sub}</small></span><Icon n="right" s={18} /></Link>
  );
  return (
    <>
      <div className="hdr"><div className="row"><Link className="ib" href="/hoje" aria-label="Voltar" style={{ marginLeft: -10 }}><Icon n="left" s={24} /></Link><div className="eyebrow">Ajustes</div></div></div>
      <h1 className="title-lg">Ajustes</h1>
      <div className="mason">
        <div className="sec"><h2>Registro</h2></div>
        <div className="list">{it('modo', 'layers', '', 'Modo de registro', s.mode === 'complete' ? 'Completo' : 'Essencial')}{it('blocos', 'list', 'n', 'Blocos do check-in', `${on} opcionais ativos`)}{it('lembretes', 'bell', 'y', 'Lembretes', 'Manhã e noite')}</div>
        <div className="sec"><h2>Meu vocabulário</h2></div>
        <div className="list">{it('fatores', 'tag', '', 'Meus fatores', 'Consumo, gatilhos, marcas do dia')}{it('minha-lista', 'list', 'y', 'Minha lista do que ajuda', `${s.coping.length} itens`)}{it('contato', 'heart', 's', 'Contato de apoio', s.support?.name ?? 'Não definido')}</div>
        <div className="sec"><h2>Privacidade</h2></div>
        <div className="list">{it('privacidade', 'lock', 'n', 'PIN e modo discreto', s.privacy.pinHash ? 'PIN ativo' : 'Sem PIN')}{it('conta', 'cloud', 's', 'Conta', syncOn ? (syncMail ?? 'Conectado') : 'Salvar meus registros')}{it('dados', 'shield', '', 'Dados e backup', syncOn ? 'Aparelho e conta' : 'Só neste aparelho')}</div>
        <div className="sec"><h2>Aparência e ajuda</h2></div>
        <div className="list">{it('aparencia', 'palette', 'y', 'Aparência', s.theme === 'dark' ? 'Escuro' : s.theme === 'light' ? 'Claro' : 'Do sistema')}{it('instalar', 'smartphone', '', 'Instalar o app', 'Tela inicial')}{it('ajuda', 'info', 'n', 'Ajuda e apoio', 'CVV 188')}</div>
      </div>
      <div style={{ height: 16 }} />
      <Link className="btn" href="/pausa" style={{ maxWidth: 420 }}><Icon n="pause" s={18} /> Modo Pausa</Link>
    </>
  );
}
