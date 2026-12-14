// Números do mês para o financeiro. GET ?mes=AAAA-MM
import { requireFinanceiro } from '@/lib/financeiro-auth';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { diaBR, mesBR, limitesMesBR, mesValido } from '@/lib/datas';
import { lerPagamentos } from '@/lib/pagamentos';
import { FORMAS } from '@/lib/formas';

export const dynamic = 'force-dynamic';

const arredondar = (v) => Math.round(v * 100) / 100;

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

    const pedidos = rPedidos.data;
    const contas = rContas.data;
    const pagamentos = await lerPagamentos(contas.map((c) => c.id));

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
    const doDia = (iso) => {
      const dia = diaBR(iso);
      if (!dias.has(dia)) dias.set(dia, { dia, recebido: 0, contas: 0, vendas: 0, pedidos: 0 });
      return dias.get(dia);
    };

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
      else for (const [id] of FORMAS) porForma[id] += Number(pag[id] || 0);
    }

    const mesAtual = mesBR(new Date().toISOString());
    const meses = [...new Set([mesAtual, ...rDatas.data.map((p) => mesBR(p.criado_em))])].sort().reverse();

    return Response.json({
      mes,
      meses,
      recebido: arredondar(recebido),
      taxa: arredondar(taxa),
      vendas: arredondar(vendas),
      totalPedidos: pedidos.length,
      totalContas: contas.length,
      porForma,
      semForma: arredondar(semForma),
      porDia: [...dias.values()].sort((a, b) => b.dia.localeCompare(a.dia)),
      pratos: [...pratos.values()].sort((a, b) => b.quantidade - a.quantidade).slice(0, 15),
      contas: contas.map((c) => ({ id: c.id, mesa: c.mesa, total: Number(c.total), quando: c.concluido_em, pagamento: pagamentos[c.id] || null })),
    });
  } catch (err) {
    return Response.json({ erro: err.message }, { status: 500 });
  }
}
