'use client';

// A equipe lança embalagem para viagem numa comanda.
import { useState } from 'react';
import { EMBALAGEM } from '@/lib/formas';

const moeda = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export default function ModalEmbalagem({ mesa, onFechar, onAdicionado }) {
  const [quantidade, setQuantidade] = useState(1);
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);

  async function adicionar() {
    setSalvando(true);
    setErro('');
    try {
      const r = await fetch('/api/admin/embalagem', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mesa, quantidade }),
      });
      const dados = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(dados.erro || 'Não foi possível adicionar.');
      onAdicionado();
    } catch (err) {
      setErro(err.message);
      setSalvando(false);
    }
  }

  return (
    <div className="overlay">
      <div className="modal" role="dialog" aria-label="Embalagem para viagem">
        <div className="modal-cab">
          <h3>Embalagem: {mesa}</h3>
        </div>
        <div className="modal-corpo">
          <p style={{ margin: '0 0 8px', fontWeight: 600 }}>Quantas embalagens? ({moeda(EMBALAGEM.preco)} cada)</p>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <button className="btn md line" type="button" aria-label="Menos uma" onClick={() => setQuantidade((q) => Math.max(1, q - 1))}>
              −
            </button>
            <b style={{ fontSize: 22, minWidth: 30, textAlign: 'center' }}>{quantidade}</b>
            <button className="btn md line" type="button" aria-label="Mais uma" onClick={() => setQuantidade((q) => Math.min(20, q + 1))}>
              +
            </button>
            <b className="money" style={{ marginLeft: 'auto', fontSize: 20 }}>{moeda(EMBALAGEM.preco * quantidade)}</b>
          </div>
          {erro && <p style={{ margin: '8px 0 0', color: 'var(--danger)', fontWeight: 600 }}>{erro}</p>}
        </div>
        <div className="acoes">
          <button className="btn line" type="button" disabled={salvando} onClick={onFechar}>
            Cancelar
          </button>
          <button className="btn" type="button" disabled={salvando} onClick={adicionar}>
            Adicionar
          </button>
        </div>
      </div>
    </div>
  );
}
