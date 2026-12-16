'use client';

// Janela "Como o cliente pagou?" (usada no painel da equipe e no financeiro).
// Com "subtotal" (ao concluir a conta) também pergunta se o cliente pagou os 10%.
import { useState } from 'react';
import { FORMAS, lerValor } from '@/lib/formas';

const moeda = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export default function ModalPagamento({ titulo, total, subtotal, onConfirmar, onFechar }) {
  const [dividir, setDividir] = useState(false);
  const [valores, setValores] = useState({});
  const [salvando, setSalvando] = useState(false);
  const [comServico, setComServico] = useState(true);
  const [digitado, setDigitado] = useState(null); // null = usa o valor calculado

  const perguntaServico = subtotal !== undefined;
  const calculado = perguntaServico && !comServico ? subtotal : total;
  const emTexto = (v) => Number(v).toFixed(2).replace('.', ',');
  const cobrado = digitado === null ? calculado : lerValor(digitado);
  const diferenca = Math.round((cobrado - calculado) * 100) / 100;
  const taxa = Math.round((total - (subtotal ?? total)) * 100) / 100;

  const soma = FORMAS.reduce((s, [id]) => s + Math.round(lerValor(valores[id]) * 100), 0);
  const falta = (Math.round(cobrado * 100) - soma) / 100;

  async function confirmar(pagamento) {
    setSalvando(true);
    try {
      await onConfirmar(pagamento, perguntaServico ? { comServico, valorPago: cobrado, consumo: subtotal } : undefined);
    } catch (err) {
      alert(err.message);
      setSalvando(false);
    }
  }

  const linha = { display: 'flex', justifyContent: 'space-between', gap: 12 };

  return (
    <div className="overlay">
      <div className="modal" role="dialog" aria-label="Forma de pagamento">
        <div className="modal-cab">
          <h3>{titulo}</h3>
        </div>
        <div className="modal-corpo">
          {perguntaServico && (
            <>
              <p style={{ margin: '0 0 8px', fontWeight: 600 }}>O cliente pagou os 10%?</p>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 14 }}>
                {[
                  [true, 'Sim, pagou'],
                  [false, 'Não pagou'],
                ].map(([valor, rotulo]) => (
                  <button
                    key={rotulo}
                    className={'btn md' + (comServico === valor ? '' : ' line')}
                    type="button"
                    aria-pressed={comServico === valor}
                    disabled={salvando}
                    onClick={() => {
                      setComServico(valor);
                      setDigitado(null);
                    }}
                  >
                    {rotulo}
                  </button>
                ))}
              </div>
              <div className="money" style={{ ...linha, color: 'var(--ink-2)' }}>
                <span>Consumo</span>
                <span>{moeda(subtotal)}</span>
              </div>
              <div className="money" style={{ ...linha, color: 'var(--ink-2)' }}>
                <span>10% de serviço</span>
                <span>{comServico ? moeda(taxa) : 'não pagou'}</span>
              </div>
            </>
          )}
          {perguntaServico ? (
            <div style={{ margin: '6px 0 16px' }}>
              <label style={{ ...linha, alignItems: 'center', fontSize: 20, fontWeight: 700 }}>
                <span>Valor pago</span>
                <input
                  className="in money"
                  style={{ width: 150, textAlign: 'right', fontSize: 20, fontWeight: 700 }}
                  inputMode="decimal"
                  value={digitado ?? emTexto(calculado)}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => setDigitado(e.target.value)}
                />
              </label>
              {!cobrado ? (
                <p style={{ margin: '6px 0 0', color: 'var(--danger)', fontWeight: 600 }}>Digite o valor pago.</p>
              ) : diferenca !== 0 ? (
                <p className="money" style={{ margin: '6px 0 0', color: 'var(--danger)', fontWeight: 600 }}>
                  {moeda(Math.abs(diferenca))} {diferenca < 0 ? 'a menos' : 'a mais'} que a conta ({moeda(calculado)})
                </p>
              ) : null}
            </div>
          ) : (
            <div className="money" style={{ ...linha, fontSize: 20, fontWeight: 700, margin: '6px 0 16px' }}>
              <span>Valor cobrado</span>
              <span>{moeda(cobrado)}</span>
            </div>
          )}
          <p style={{ margin: '0 0 10px', fontWeight: 600 }}>Como o cliente pagou?</p>
          {!dividir ? (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              {FORMAS.map(([id, nome]) => (
                <button key={id} className="btn" type="button" disabled={salvando || !cobrado} onClick={() => confirmar({ [id]: cobrado })}>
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
              disabled={salvando || !cobrado || falta !== 0}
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
