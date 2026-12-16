// Números do mês para o financeiro. GET ?mes=AAAA-MM
import { requireFinanceiro } from '@/lib/financeiro-auth';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { diaBR, mesBR, limitesMesBR, mesValido } from '@/lib/datas';
import { lerPagamentos } from '@/lib/pagamentos';
import { FORMAS } from '@/lib/formas';
import { conferir } from '@/lib/conferencia';
import { lerLancamentos, mesesComLancamento } from '@/lib/lancamentos';

export const dynamic = 'force-dynamic';

const arredondar = (v) => Math.round(v * 100) / 100;

// Para onde vai cada forma de pagamento. Fica só no servidor (só aparece para quem entrou no financeiro).
const BANCOS = [
  { nome: 'PagBank', curto: 'PagBank', detalhe: 'débito e crédito', formas: ['debito', 'credito'] },
  { nome: 'C6 (conta do Admon)', curto: 'C6 Admon', detalhe: 'Pix', formas: ['pix'] },
  { nome: 'C6 (conta da Thanaa)', curto: 'C6 Thanaa', detalhe: 'iFood, 99Food e encomendas (lançados à mão)', formas: [] },
  { nome: 'Caixa', curto: 'Caixa', detalhe: 'dinheiro', formas: ['dinheiro'] },
];
const BANCO_DOS_LANCAMENTOS = BANCOS.findIndex((b) => b.formas.length === 0);
const somaDoBanco = (banco, valores) => banco.formas.reduce((s, id) => s + Number(valores?.[id] || 0), 0);

export async function GET(request) {
  const naoAutenticado = await requireFinanceiro();
  if (naoAutenticado) return naoAutenticado;

  const pedido = new URL(request.url).searchParams.get('mes');
  const mes = mesValido(pedido) ? pedido : mesBR(new Date().toISOString());
  const { inicio, fim } = limitesMesBR(mes);
  const db = supabaseAdmin();

  try {
    const [rPedidos, rContas, rDatas] = await Promise.all([
      db.from('csf_pedidos').select('id, total, criado_em').neq('status', 'cancelado').gte('criado_em', inicio).lt('criado_em', fim),
      db
        .from('csf_fechamentos')
        .select('id, mesa, total, taxa_servico, incluiu_servico, concluido_em')
        .eq('status', 'concluido')
        .gte('concluido_em', inicio)
        .lt('concluido_em', fim)
        .order('concluido_em', { ascending: false }),
      db.from('csf_pedidos').select('criado_em'),
    ]);
    for (const r of [rPedidos, rContas, rDatas]) if (r.error) throw r.error;

    // para a conferência: pedidos e contas com 18h de folga antes e depois do mês
    const folga = 18 * 3600000;
    const antes = new Date(new Date(inicio).getTime() - folga).toISOString();
    const depois = new Date(new Date(fim).getTime() + folga).toISOString();
    const [rPedidosConf, rContasConf] = await Promise.all([
      db.from('csf_pedidos').select('mesa, total, criado_em').neq('status', 'cancelado').gte('criado_em', antes).lt('criado_em', fim),
      db.from('csf_fechamentos').select('id, mesa, subtotal, concluido_em').eq('status', 'concluido').gte('concluido_em', antes).lt('concluido_em', depois),
    ]);
    for (const r of [rPedidosConf, rContasConf]) if (r.error) throw r.error;
    const conferencia = conferir({ pedidos: rPedidosConf.data, contas: rContasConf.data, de: inicio, ate: fim });

    const pedidos = rPedidos.data;
    const contas = rContas.data;
    const pagamentos = await lerPagamentos(contas.map((c) => c.id));
    const [lancamentos, mesesLancados] = await Promise.all([lerLancamentos(mes), mesesComLancamento()]);

    // pratos mais vendidos (em blocos, para não passar do tamanho do endereço)
    const pratos = new Map();
    for (let i = 0; i < pedidos.length; i += 200) {
      const { data, error } = await db
        .from('csf_itens_pedido')
        .select('nome_prato, quantidade, subtotal')
        .in('pedido_id', pedidos.slice(i, i + 200).map((p) => p.id));
      if (error) throw error;
      for (const item of data) {
        const nome = String(item.nome_prato).trim();
        const atual = pratos.get(nome) || { nome, quantidade: 0, valor: 0 };
        atual.quantidade += item.quantidade;
        atual.valor += Number(item.subtotal);
        pratos.set(nome, atual);
      }
    }

    const dias = new Map();
    const doDiaChave = (dia) => {
      if (!dias.has(dia)) dias.set(dia, { dia, recebido: 0, contas: 0, vendas: 0, pedidos: 0, bancos: BANCOS.map(() => 0) });
      return dias.get(dia);
    };
    const doDia = (iso) => doDiaChave(diaBR(iso));

    let vendas = 0;
    for (const p of pedidos) {
      vendas += Number(p.total);
      const d = doDia(p.criado_em);
      d.vendas += Number(p.total);
      d.pedidos += 1;
    }

    let recebido = 0;
    let taxa = 0;
    const porForma = Object.fromEntries(FORMAS.map(([id]) => [id, 0]));
    let semForma = 0;
    for (const c of contas) {
      const total = Number(c.total);
      recebido += total;
      if (c.incluiu_servico) taxa += Number(c.taxa_servico);
      const d = doDia(c.concluido_em);
      d.recebido += total;
      d.contas += 1;
      const pag = pagamentos[c.id];
      if (!pag) semForma += total;
      else {
        for (const [id] of FORMAS) porForma[id] += Number(pag[id] || 0);
        BANCOS.forEach((banco, i) => (d.bancos[i] += somaDoBanco(banco, pag)));
      }
    }

    let fora = 0;
    for (const l of lancamentos) {
      fora += l.valor;
      const d = doDiaChave(l.data);
      d.recebido += l.valor;
      d.bancos[BANCO_DOS_LANCAMENTOS] += l.valor;
    }

    const mesAtual = mesBR(new Date().toISOString());
    const meses = [...new Set([mesAtual, ...mesesLancados, ...rDatas.data.map((p) => mesBR(p.criado_em))])].sort().reverse();

    return Response.json({
      mes,
      meses,
      recebido: arredondar(recebido + fora),
      recebidoContas: arredondar(recebido),
      recebidoFora: arredondar(fora),
      lancamentos,
      conferencia,
      taxa: arredondar(taxa),
      vendas: arredondar(vendas),
      totalPedidos: pedidos.length,
      totalContas: contas.length,
      porForma,
      semForma: arredondar(semForma),
      bancos: BANCOS.map((b, i) => ({ nome: b.nome, detalhe: b.detalhe, valor: arredondar(i === BANCO_DOS_LANCAMENTOS ? fora : somaDoBanco(b, porForma)) })),
      porDia: [...dias.values()]
        .sort((a, b) => b.dia.localeCompare(a.dia))
        .map((d) => ({ ...d, bancos: BANCOS.map((b, i) => ({ nome: b.curto, valor: arredondar(d.bancos[i]) })).filter((b) => b.valor > 0) })),
      pratos: [...pratos.values()].sort((a, b) => b.quantidade - a.quantidade).slice(0, 15),
      contas: contas.map((c) => ({ id: c.id, mesa: c.mesa, total: Number(c.total), quando: c.concluido_em, pagamento: pagamentos[c.id] || null })),
    });
  } catch (err) {
    return Response.json({ erro: err.message }, { status: 500 });
  }
}
