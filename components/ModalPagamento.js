'use client';

// Janela "Como o cliente pagou?" (usada no painel da equipe e no financeiro)
import { useState } from 'react';
import { FORMAS } from '@/lib/formas';

const moeda = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

// aceita "10", "10,50" ou "10.50"
function lerValor(texto) {
  let t = String(texto || '').trim();
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  const n = Number(t);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0;
}

export default function ModalPagamento({ titulo, total, onConfirmar, onFechar }) {
  const [dividir, setDividir] = useState(false);
  const [valores, setValores] = useState({});
  const [salvando, setSalvando] = useState(false);

  const soma = FORMAS.reduce((s, [id]) => s + Math.round(lerValor(valores[id]) * 100), 0);
  const falta = (Math.round(total * 100) - soma) / 100;

  async function confirmar(pagamento) {
    setSalvando(true);
    try {
      await onConfirmar(pagamento);
    } catch (err) {
      alert(err.message);
      setSalvando(false);
    }
  }

  return (
    <div className="overlay">
      <div className="modal" role="dialog" aria-label="Forma de pagamento">
        <div className="modal-cab">
          <h3>{titulo}</h3>
        </div>
        <div className="modal-corpo">
          <p style={{ margin: '0 0 14px', fontSize: 16 }}>
            Total: <b className="money">{moeda(total)}</b>. Como o cliente pagou?
          </p>
          {!dividir ? (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              {FORMAS.map(([id, nome]) => (
                <button key={id} className="btn" type="button" disabled={salvando} onClick={() => confirmar({ [id]: total })}>
                  {nome}
                </button>
              ))}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {FORMAS.map(([id, nome]) => (
                <label key={id} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <span style={{ flex: 1, fontWeight: 600 }}>{nome}</span>
                  <input
                    className="in"
                    style={{ width: 130, textAlign: 'right' }}
                    inputMode="decimal"
                    placeholder="0,00"
                    value={valores[id] || ''}
                    onChange={(e) => setValores((v) => ({ ...v, [id]: e.target.value }))}
                  />
                </label>
              ))}
              <p className="money" style={{ margin: 0, fontWeight: 600, color: falta === 0 ? 'inherit' : 'var(--danger)' }}>
                {falta === 0 ? 'Valores conferem.' : falta > 0 ? `Falta ${moeda(falta)}` : `Passou ${moeda(-falta)}`}
              </p>
            </div>
          )}
        </div>
        <div className="acoes">
          <button className="btn line" type="button" disabled={salvando} onClick={onFechar}>
            Cancelar
          </button>
          {dividir ? (
            <button
              className="btn"
              type="button"
              disabled={salvando || falta !== 0}
              onClick={() => confirmar(Object.fromEntries(FORMAS.map(([id]) => [id, lerValor(valores[id])])))}
            >
              Confirmar
            </button>
          ) : (
            <button className="btn line" type="button" disabled={salvando} onClick={() => setDividir(true)}>
              Dividir pagamento
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
