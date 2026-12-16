// Confere os pedidos contra as contas concluídas, para mostrar no financeiro onde os valores não batem.
// Cada pedido pertence à primeira conta da mesma comanda concluída depois dele (dentro de 18h).

const JANELA_MS = 18 * 3600000;
const centavos = (v) => Math.round(Number(v) * 100);

// pedidos: [{ mesa, total, criado_em }] sem os cancelados
// contas:  [{ id, mesa, subtotal, concluido_em }] só as concluídas
// Os dois precisam trazer uma folga de 18h além do mês; "de" e "ate" dizem o que é do mês.
export function conferir({ pedidos, contas, de, ate, agora = Date.now() }) {
  const inicio = new Date(de).getTime();
  const fim = new Date(ate).getTime();
  const doMes = (t) => t >= inicio && t < fim;

  const porMesa = new Map();
  for (const c of contas) {
    const conta = { ...c, quando: new Date(c.concluido_em).getTime(), soma: 0 };
    const mesa = String(c.mesa).trim();
    if (!porMesa.has(mesa)) porMesa.set(mesa, []);
    porMesa.get(mesa).push(conta);
  }
  for (const lista of porMesa.values()) lista.sort((a, b) => a.quando - b.quando);

  const semConta = [];
  for (const p of pedidos) {
    const t = new Date(p.criado_em).getTime();
    const mesa = String(p.mesa).trim();
    const conta = (porMesa.get(mesa) || []).find((c) => c.quando >= t && c.quando - t < JANELA_MS);
    if (conta) conta.soma += centavos(p.total);
    else if (doMes(t) && centavos(p.total) > 0) {
      semConta.push({ mesa, quando: p.criado_em, valor: Number(p.total), aberta: agora - t < JANELA_MS });
    }
  }

  const diferentes = [];
  for (const conta of [...porMesa.values()].flat()) {
    if (!doMes(conta.quando) || centavos(conta.subtotal) === conta.soma) continue;
    diferentes.push({
      id: conta.id,
      mesa: conta.mesa,
      quando: conta.concluido_em,
      cobrado: Number(conta.subtotal),
      pedidos: conta.soma / 100,
    });
  }

  const recentes = (a, b) => new Date(b.quando) - new Date(a.quando);
  return { semConta: semConta.sort(recentes), diferentes: diferentes.sort(recentes) };
}
