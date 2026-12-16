// Confere os pedidos contra as contas concluídas, para mostrar no financeiro onde os valores não batem.
// Cada pedido pertence à primeira conta da mesma comanda concluída depois dele (dentro de 18h).

const JANELA_MS = 18 * 3600000;
const centavos = (v) => Math.round(Number(v) * 100);

// pedidos: [{ mesa, total, criado_em }] sem os cancelados
// contas:  [{ id, mesa, subtotal, concluido_em }] só as concluídas
// Os dois precisam trazer uma folga de 18h além do mês; "de" e "ate" dizem o que é do mês.
// conferidas: ids de contas que o dono já disse que estão certas.
export function conferir({ pedidos, contas, de, ate, conferidas = [], agora = Date.now() }) {
  const inicio = new Date(de).getTime();
  const fim = new Date(ate).getTime();
  const doMes = (t) => t >= inicio && t < fim;
  const ok = new Set(conferidas.map(String));

  const porMesa = new Map();
  for (const c of contas) {
    const conta = { ...c, quando: new Date(c.concluido_em).getTime(), soma: 0, semTaxa: 0 };
    const mesa = String(c.mesa).trim();
    if (!porMesa.has(mesa)) porMesa.set(mesa, []);
    porMesa.get(mesa).push(conta);
  }
  for (const lista of porMesa.values()) lista.sort((a, b) => a.quando - b.quando);

  // pedidos sem conta, juntados por comanda (uma "visita" = até 18h a partir do primeiro pedido)
  const grupos = [];
  const abertoDaMesa = new Map();
  const emOrdem = [...pedidos].sort((a, b) => new Date(a.criado_em) - new Date(b.criado_em));
  for (const p of emOrdem) {
    const t = new Date(p.criado_em).getTime();
    const mesa = String(p.mesa).trim();
    const conta = (porMesa.get(mesa) || []).find((c) => c.quando >= t && c.quando - t < JANELA_MS);
    if (conta) {
      conta.soma += centavos(p.total);
      conta.semTaxa += centavos(p.semTaxa || 0);
      continue;
    }
    if (!doMes(t) || centavos(p.total) <= 0) continue;
    let g = abertoDaMesa.get(mesa);
    if (!g || t - g.primeiro >= JANELA_MS) {
      g = { mesa: p.mesa, primeiro: t, ultimo: t, soma: 0, semTaxa: 0, pedidos: 0 };
      abertoDaMesa.set(mesa, g);
      grupos.push(g);
    }
    g.ultimo = t;
    g.soma += centavos(p.total);
    g.semTaxa += centavos(p.semTaxa || 0);
    g.pedidos += 1;
  }

  const semConta = grupos.map((g) => ({
    chave: `${g.mesa}|${g.primeiro}`,
    mesa: g.mesa,
    primeiro: new Date(g.primeiro).toISOString(),
    quando: new Date(g.ultimo).toISOString(),
    valor: g.soma / 100,
    semTaxa: g.semTaxa / 100,
    pedidos: g.pedidos,
    aberta: agora - g.ultimo < JANELA_MS,
  }));

  const diferentes = [];
  for (const conta of [...porMesa.values()].flat()) {
    if (!doMes(conta.quando) || centavos(conta.subtotal) === conta.soma || ok.has(String(conta.id))) continue;
    diferentes.push({
      id: conta.id,
      mesa: conta.mesa,
      quando: conta.concluido_em,
      cobrado: Number(conta.subtotal),
      pedidos: conta.soma / 100,
      semTaxa: conta.semTaxa / 100,
    });
  }

  const recentes = (a, b) => new Date(b.quando) - new Date(a.quando);
  // embalagem de cada conta (não paga os 10%)
  const semTaxaPorConta = {};
  for (const conta of [...porMesa.values()].flat()) if (conta.semTaxa) semTaxaPorConta[conta.id] = conta.semTaxa / 100;

  return { semConta: semConta.sort(recentes), diferentes: diferentes.sort(recentes), semTaxaPorConta };
}
