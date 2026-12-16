'use client';

// Financeiro (acesso só do dono, com senha própria).
// Aparece em /financeiro e como aba do painel (embutido): no painel, pede a senha toda vez que a aba é aberta.
import { useCallback, useEffect, useState } from 'react';
import ModalPagamento from '@/components/ModalPagamento';
import { FORMAS, ORIGENS, textoPagamento, lerValor } from '@/lib/formas';

const moeda = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const nomeMes = (m) => {
  const [ano, mes] = m.split('-').map(Number);
  const texto = new Date(ano, mes - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  return texto.charAt(0).toUpperCase() + texto.slice(1);
};
const nomeDia = (d) => new Date(d + 'T12:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', weekday: 'short' });
const quandoBR = (iso) =>
  new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });

async function api(caminho, corpo) {
  const resp = await fetch('/api/financeiro' + caminho, {
    cache: 'no-store',
    ...(corpo ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) } : {}),
  });
  const dados = await resp.json().catch(() => ({}));
  if (!resp.ok) throw Object.assign(new Error(dados.erro || 'Não foi possível completar.'), { status: resp.status });
  return dados;
}

export default function Financeiro({ embutido = false }) {
  const [sessao, setSessao] = useState(null);

  const conferir = useCallback(() => {
    api('/sessao')
      .then(setSessao)
      .catch(() => setSessao({ erro: true }));
  }, []);
  useEffect(() => {
    if (!embutido) {
      conferir();
      return;
    }
    // no computador da equipe o financeiro não fica aberto: tranca ao entrar e ao sair da aba
    const trancar = () => api('/entrar', { acao: 'sair' }).catch(() => {});
    trancar().then(conferir);
    return () => {
      trancar();
    };
  }, [embutido, conferir]);

  if (!sessao) return <div className="vazio">Carregando...</div>;
  if (sessao.erro) return <div className="vazio">Não foi possível abrir o financeiro. Tente de novo daqui a pouco.</div>;
  if (!sessao.autenticado) return <Entrada embutido={embutido} criar={!sessao.temSenha} onEntrar={conferir} />;
  return <Painel embutido={embutido} onSair={conferir} />;
}

function Entrada({ embutido, criar, onEntrar }) {
  const [campos, setCampos] = useState({ senha: '', senhaPainel: '', nova: '', repetir: '' });
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const mudar = (campo) => (e) => setCampos((c) => ({ ...c, [campo]: e.target.value }));

  async function enviar(e) {
    e.preventDefault();
    setErro('');
    if (criar && campos.nova !== campos.repetir) return setErro('As duas senhas novas não são iguais.');
    setEnviando(true);
    try {
      await api('/entrar', criar ? { acao: 'criar', senhaPainel: campos.senhaPainel, nova: campos.nova } : { acao: 'entrar', senha: campos.senha });
      onEntrar();
    } catch (err) {
      setErro(err.message);
      setEnviando(false);
    }
  }

  const campo = (id, rotulo, autoComplete) => (
    <div className="field">
      <label htmlFor={id}>{rotulo}</label>
      <input id={id} className="input" style={{ height: 50 }} type="password" autoComplete={autoComplete} required value={campos[id]} onChange={mudar(id)} />
    </div>
  );

  return (
    <div className={embutido ? 'panel' : 'login'}>
      <div className="lado-form">
        <form onSubmit={enviar} style={embutido ? { display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 360 } : undefined}>
          <h1 style={{ fontSize: 30, margin: 0 }}>Financeiro</h1>
          {criar ? (
            <>
              <p style={{ margin: 0, color: 'var(--ink-2)' }}>
                Primeira vez: crie a senha que só você vai usar. Para confirmar que é você, digite também a senha atual do painel.
              </p>
              {campo('senhaPainel', 'Senha do painel (a que já existe)', 'off')}
              {campo('nova', 'Senha nova do financeiro (mínimo 6)', 'new-password')}
              {campo('repetir', 'Repita a senha nova', 'new-password')}
            </>
          ) : (
            campo('senha', 'Senha do financeiro', 'current-password')
          )}
          {erro && <p style={{ margin: 0, color: 'var(--danger)', fontWeight: 600 }}>{erro}</p>}
          <button className="btn block" type="submit" disabled={enviando}>
            {enviando ? 'Aguarde...' : criar ? 'Criar senha e entrar' : 'Entrar'}
          </button>
        </form>
      </div>
    </div>
  );
}

function Cartao({ rotulo, valor, detalhe }) {
  return (
    <div className="kpi">
      <div className="k">{rotulo}</div>
      <div className="v money">{valor}</div>
      {detalhe && (
        <div className="muted" style={{ fontSize: 12.5, marginTop: 4 }}>
          {detalhe}
        </div>
      )}
    </div>
  );
}

function Barra({ nome, valor, maior, direita }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(90px,1.2fr) 1.5fr auto', gap: 12, alignItems: 'center', padding: '8px 0', borderBottom: '1px solid var(--line)' }}>
      <span style={{ fontWeight: 600 }}>{nome}</span>
      <div className="bar-bg">
        <div className="bar" style={{ width: (maior > 0 ? Math.round((valor / maior) * 100) : 0) + '%' }} />
      </div>
      <span className="money" style={{ textAlign: 'right' }}>
        {direita}
      </span>
    </div>
  );
}

function Lancamentos({ lancamentos, onMudou }) {
  const hoje = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
  const [campos, setCampos] = useState({ data: hoje, origem: 'ifood', valor: '', obs: '' });
  const [salvando, setSalvando] = useState(false);
  const mudar = (campo) => (e) => setCampos((c) => ({ ...c, [campo]: e.target.value }));
  const nomeOrigem = Object.fromEntries(ORIGENS);

  async function lancar(e) {
    e.preventDefault();
    const valor = lerValor(campos.valor);
    if (!valor) return alert('Digite o valor. Exemplo: 150,00');
    setSalvando(true);
    try {
      await api('/lancamentos', { ...campos, valor });
      setCampos((c) => ({ ...c, valor: '', obs: '' }));
      onMudou(campos.data.slice(0, 7));
    } catch (err) {
      alert(err.message);
    }
    setSalvando(false);
  }

  async function excluir(l) {
    if (!confirm(`Excluir o lançamento de ${nomeOrigem[l.origem]} de ${moeda(l.valor)}?`)) return;
    try {
      await api('/lancamentos', { excluir: l.id });
      onMudou();
    } catch (err) {
      alert(err.message);
    }
  }

  return (
    <section className="panel">
      <div className="panel-h">
        <h3>iFood, 99Food e encomendas do site (lançar à mão)</h3>
      </div>
      <form className="linha" onSubmit={lancar} style={{ marginBottom: 12 }}>
        <input className="in" type="date" aria-label="Data" required value={campos.data} onChange={mudar('data')} />
        <select className="select" aria-label="De onde veio" value={campos.origem} onChange={mudar('origem')}>
          {ORIGENS.map(([id, nome]) => (
            <option key={id} value={id}>
              {nome}
            </option>
          ))}
        </select>
        <input className="in" style={{ width: 120 }} inputMode="decimal" aria-label="Valor" placeholder="Valor" required value={campos.valor} onChange={mudar('valor')} />
        <input className="in" style={{ flex: '1 1 160px' }} aria-label="Observação" placeholder="Observação (opcional)" maxLength={120} value={campos.obs} onChange={mudar('obs')} />
        <button className="btn md" type="submit" disabled={salvando}>
          {salvando ? 'Salvando...' : 'Lançar'}
        </button>
      </form>
      {lancamentos.length === 0 ? (
        <p className="muted">Nada lançado neste mês.</p>
      ) : (
        <p className="muted money">
          {ORIGENS.map(([id, nome]) => `${nome} ${moeda(lancamentos.reduce((s, l) => s + (l.origem === id ? l.valor : 0), 0))}`).join(' · ')}
        </p>
      )}
      {lancamentos.map((l) => (
        <div key={l.id} className="linha" style={{ padding: '10px 0', borderBottom: '1px solid var(--line)' }}>
          <span className="muted money" style={{ width: 92 }}>
            {nomeDia(l.data)}
          </span>
          <span style={{ flex: '1 1 140px', fontWeight: 600 }}>
            {nomeOrigem[l.origem]}
            {l.obs && <small className="muted" style={{ display: 'block', fontWeight: 400 }}>{l.obs}</small>}
          </span>
          <b className="money">{moeda(l.valor)}</b>
          <button className="btn sm line" type="button" onClick={() => excluir(l)}>
            Excluir
          </button>
        </div>
      ))}
    </section>
  );
}

// Onde os pedidos e o financeiro não batem
function Conferencia({ mes, vendas, taxa, recebido, conferencia, onMudou }) {
  const { semConta, diferentes } = conferencia;
  const [salvando, setSalvando] = useState(false);
  const pendentes = semConta.filter((p) => !p.aberta).length + diferentes.length;

  async function corrigir(alvo, pergunta) {
    if (!confirm(pergunta)) return;
    setSalvando(true);
    try {
      await api('/ajustar', { mes, ...alvo });
      await onMudou();
    } catch (err) {
      alert(err.message);
    }
    setSalvando(false);
  }
  const botao = (texto, alvo, pergunta) => (
    <button className="btn sm line" type="button" disabled={salvando} onClick={() => corrigir(alvo, pergunta)}>
      {texto}
    </button>
  );
  const somaSemConta = semConta.reduce((s, p) => s + p.valor, 0);
  const linha = { padding: '10px 0', borderBottom: '1px solid var(--line)' };

  return (
    <section className="panel">
      <div className="panel-h">
        <h3>Conferência com os pedidos</h3>
      </div>
      <p style={{ marginTop: 0 }}>
        Na tela de pedidos os valores são <b>sem os 10%</b>. Aqui o recebido é o que o cliente pagou, <b>com os 10%</b>.
      </p>
      <p>
        Pedidos do mês {moeda(vendas)} · taxa de 10% cobrada {moeda(taxa)} · recebido nas contas {moeda(recebido)}
      </p>

      {semConta.length === 0 && diferentes.length === 0 && <p className="muted">Todos os pedidos do mês batem com as contas.</p>}
      {pendentes > 1 && (
        <button
          className="btn md"
          type="button"
          disabled={salvando}
          onClick={() =>
            corrigir(
              { todas: true },
              `Confirma que os ${pendentes} itens abaixo foram cobrados certo? As contas vão ser corrigidas para o valor dos pedidos (com os 10%). Mesas ainda abertas não mudam.`
            )
          }
        >
          {salvando ? 'Corrigindo...' : `Cobrei tudo certo: corrigir os ${pendentes}`}
        </button>
      )}

      {semConta.length > 0 && (
        <>
          <h4 style={{ margin: '14px 0 0' }}>
            Pedidos sem conta concluída: {semConta.length} ({moeda(somaSemConta)})
          </h4>
          {semConta.map((p) => (
            <div key={p.chave} className="linha" style={linha}>
              <span className="muted money" style={{ width: 108 }}>
                {quandoBR(p.quando)}
              </span>
              <span style={{ flex: '1 1 120px', fontWeight: 600 }}>{p.mesa ? 'Mesa ' + p.mesa : 'Sem mesa'}</span>
              <span className={'tag ' + (p.aberta ? 'neutral' : 'warn')}>{p.aberta ? 'mesa ainda aberta' : 'sem conta fechada'}</span>
              <b className="money">{moeda(p.valor)}</b>
              {!p.aberta &&
                botao('Cobrei certo', { grupo: p.chave }, `Registrar a conta de "${p.mesa || 'Sem mesa'}" como paga? ${moeda(p.valor)} mais 10%.`)}
            </div>
          ))}
        </>
      )}

      {diferentes.length > 0 && (
        <>
          <h4 style={{ margin: '14px 0 0' }}>Contas cobradas com valor diferente dos pedidos: {diferentes.length}</h4>
          {diferentes.map((c) => (
            <div key={c.id} className="linha" style={linha}>
              <span className="muted money" style={{ width: 108 }}>
                {quandoBR(c.quando)}
              </span>
              <span style={{ flex: '1 1 120px', fontWeight: 600 }}>Mesa {c.mesa}</span>
              <span className="money">
                pedidos {moeda(c.pedidos)} · cobrado {moeda(c.cobrado)}
              </span>
              <b className="money">
                {c.pedidos > c.cobrado ? 'faltou ' : 'sobrou '}
                {moeda(Math.abs(c.pedidos - c.cobrado))}
              </b>
              {botao(
                'Cobrei certo',
                { conta: c.id },
                c.pedidos > c.cobrado
                  ? `A conta de "${c.mesa}" vai passar de ${moeda(c.cobrado)} para ${moeda(c.pedidos)} (mais os 10%). Confirma?`
                  : `Confirmar que a conta de "${c.mesa}" está certa em ${moeda(c.cobrado)}? Ela sai desta lista.`
              )}
            </div>
          ))}
          <p className="muted">Valores sem os 10%.</p>
        </>
      )}
    </section>
  );
}

function Painel({ embutido, onSair }) {
  const Caixa = embutido ? 'div' : 'main';
  const [mes, setMes] = useState('');
  const [dados, setDados] = useState(null);
  const [erro, setErro] = useState('');
  const [editando, setEditando] = useState(null);

  const carregar = useCallback(() => {
    api('/dados' + (mes ? '?mes=' + mes : ''))
      .then((d) => {
        setDados(d);
        setErro('');
      })
      .catch((err) => (err.status === 401 ? onSair() : setErro(err.message)));
  }, [mes, onSair]);
  useEffect(carregar, [carregar]);

  async function sair() {
    await api('/entrar', { acao: 'sair' });
    onSair();
  }

  async function trocarSenha() {
    const atual = prompt('Senha atual do financeiro:');
    if (!atual) return;
    const nova = prompt('Senha nova (mínimo 6 caracteres):');
    if (!nova) return;
    if (prompt('Repita a senha nova:') !== nova) return alert('As duas senhas novas não são iguais.');
    try {
      await api('/entrar', { acao: 'trocar', atual, nova });
      alert('Senha trocada.');
    } catch (err) {
      alert(err.message);
    }
  }

  if (!dados) return <div className="vazio">{erro || 'Carregando números...'}</div>;

  const formas = [...FORMAS.map(([id, nome]) => [nome, dados.porForma[id] || 0]), ['Não informado', dados.semForma]];
  const maiorForma = Math.max(0, ...formas.map(([, v]) => v));
  const maiorDia = Math.max(0, ...dados.porDia.map((d) => d.recebido));
  const maiorPrato = Math.max(0, ...dados.pratos.map((p) => p.quantidade));

  return (
    <Caixa className={embutido ? undefined : 'main'} style={embutido ? { maxWidth: 1000 } : { maxWidth: 1000, margin: '0 auto' }}>
      <div className="topbar">
        <h1>Financeiro</h1>
        <select className="select" value={dados.mes} onChange={(e) => setMes(e.target.value)} aria-label="Mês">
          {dados.meses.map((m) => (
            <option key={m} value={m}>
              {nomeMes(m)}
            </option>
          ))}
        </select>
        <button className="btn sm line" type="button" onClick={carregar}>
          Atualizar
        </button>
        <button className="btn sm line" type="button" onClick={trocarSenha}>
          Trocar senha
        </button>
        <button className="btn sm line" type="button" onClick={sair}>
          {embutido ? 'Trancar' : 'Sair'}
        </button>
      </div>
      {erro && <p style={{ color: 'var(--danger)' }}>{erro}</p>}

      <div className="kpis">
        <Cartao rotulo="Recebido no mês" valor={moeda(dados.recebido)} detalhe={dados.recebidoFora > 0 ? `contas ${moeda(dados.recebidoContas)} + lançados ${moeda(dados.recebidoFora)}` : 'contas fechadas, com os 10%'} />
        <Cartao rotulo="Taxa de serviço (10%)" valor={moeda(dados.taxa)} />
        <Cartao
          rotulo="Contas fechadas"
          valor={dados.totalContas}
          detalhe={'média de ' + moeda(dados.totalContas ? dados.recebidoContas / dados.totalContas : 0) + ' por conta'}
        />
        <Cartao rotulo="Vendas em pedidos" valor={moeda(dados.vendas)} detalhe={dados.totalPedidos + ' pedidos, sem os 10%'} />
      </div>

      <Conferencia
        mes={dados.mes}
        vendas={dados.vendas}
        taxa={dados.taxa}
        recebido={dados.recebidoContas}
        conferencia={dados.conferencia}
        onMudou={carregar}
      />

      <section className="panel">
        <div className="panel-h">
          <h3>Bancos (onde o dinheiro entrou)</h3>
        </div>
        {dados.bancos.map((b) => (
          <Barra
            key={b.nome}
            nome={
              <>
                {b.nome}
                <small className="muted" style={{ display: 'block', fontWeight: 400 }}>
                  {b.detalhe}
                </small>
              </>
            }
            valor={b.valor}
            maior={Math.max(0, ...dados.bancos.map((x) => x.valor))}
            direita={<b>{moeda(b.valor)}</b>}
          />
        ))}
        {dados.semForma > 0 && (
          <p className="muted" style={{ marginBottom: 0 }}>
            {moeda(dados.semForma)} sem forma de pagamento marcada. Marque em &quot;Contas fechadas do mês&quot;, no fim da página.
          </p>
        )}
      </section>

      <Lancamentos
        lancamentos={dados.lancamentos}
        onMudou={(novoMes) => (novoMes && novoMes !== dados.mes ? setMes(novoMes) : carregar())}
      />

      <section className="panel">
        <div className="panel-h">
          <h3>Formas de pagamento (no restaurante)</h3>
        </div>
        {formas.map(([nome, valor]) => (
          <Barra key={nome} nome={nome} valor={valor} maior={maiorForma} direita={moeda(valor)} />
        ))}
      </section>

      <section className="panel">
        <div className="panel-h">
          <h3>Por dia</h3>
        </div>
        {dados.porDia.length === 0 && <p className="muted">Nenhuma venda neste mês.</p>}
        {dados.porDia.map((d) => (
          <Barra
            key={d.dia}
            nome={nomeDia(d.dia)}
            valor={d.recebido}
            maior={maiorDia}
            direita={
              <>
                <b>{moeda(d.recebido)}</b>
                <small className="muted" style={{ display: 'block' }}>
                  {d.contas} conta{d.contas === 1 ? '' : 's'} · pedidos {moeda(d.vendas)} sem 10%
                </small>
                {d.bancos.length > 0 && (
                  <small style={{ display: 'block' }}>{d.bancos.map((b) => `${b.nome} ${moeda(b.valor)}`).join(' · ')}</small>
                )}
              </>
            }
          />
        ))}
      </section>

      <section className="panel">
        <div className="panel-h">
          <h3>Pratos mais vendidos</h3>
        </div>
        {dados.pratos.length === 0 && <p className="muted">Nenhum prato vendido neste mês.</p>}
        {dados.pratos.map((p) => (
          <Barra key={p.nome} nome={p.nome} valor={p.quantidade} maior={maiorPrato} direita={`${p.quantidade}× · ${moeda(p.valor)}`} />
        ))}
      </section>

      <section className="panel">
        <div className="panel-h">
          <h3>Contas fechadas do mês</h3>
        </div>
        {dados.contas.length === 0 && <p className="muted">Nenhuma conta fechada neste mês.</p>}
        {dados.contas.map((c) => (
          <div key={c.id} className="linha" style={{ padding: '10px 0', borderBottom: '1px solid var(--line)' }}>
            <span className="muted money" style={{ width: 92 }}>
              {quandoBR(c.quando)}
            </span>
            <span style={{ flex: '1 1 120px', fontWeight: 600 }}>{c.mesa}</span>
            {c.semServico && <span className="tag warn">não pagou os 10%</span>}
            {Math.abs(c.diferenca) >= 0.02 && (
              <span className="tag warn">
                {moeda(Math.abs(c.diferenca))} {c.diferenca < 0 ? 'a menos' : 'a mais'}
              </span>
            )}
            <b className="money">{moeda(c.total)}</b>
            <button className="btn sm line" type="button" onClick={() => setEditando(c)}>
              {c.pagamento ? textoPagamento(c.pagamento) : 'Marcar pagamento'}
            </button>
          </div>
        ))}
      </section>

      {editando && (
        <ModalPagamento
          titulo={'Conta: ' + editando.mesa}
          total={editando.total}
          onFechar={() => setEditando(null)}
          onConfirmar={async (pagamento) => {
            await api('/pagamento', { id: editando.id, pagamento });
            setEditando(null);
            carregar();
          }}
        />
      )}
    </Caixa>
  );
}
