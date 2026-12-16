import { requireAuth } from '@/lib/auth';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { calcularTaxaServico, pedidosDaComanda, atualizarFechamentoPendente, JANELA_HORAS } from '@/lib/contas';
import { porcoesDosPratos } from '@/lib/opcoes';
import { EMBALAGEM } from '@/lib/formas';

export async function GET(request, { params }) {
  const naoAutenticado = await requireAuth();
  if (naoAutenticado) return naoAutenticado;

  const { id } = await params;
  const db = supabaseAdmin();

  const buscar = () => db.from('csf_fechamentos').select('*').eq('id', id).maybeSingle();
  let { data: fechamento, error: erroFechamento } = await buscar();
  if (erroFechamento) return Response.json({ erro: erroFechamento.message }, { status: 500 });
  if (!fechamento) return Response.json({ erro: 'Fechamento não encontrado.' }, { status: 404 });

  // Conta ainda aberta: inclui o que entrou depois de o cliente pedir a conta, e confere o total antes de imprimir.
  const aberta = fechamento.status === 'pendente' && Date.now() - new Date(fechamento.criado_em).getTime() < JANELA_HORAS * 3600000;
  if (aberta) {
    await atualizarFechamentoPendente(fechamento.mesa);
    ({ data: fechamento } = await buscar());
    if (!fechamento) return Response.json({ erro: 'Fechamento não encontrado.' }, { status: 404 });
  }
  const ate = aberta ? new Date() : fechamento.concluido_em || fechamento.criado_em;
  const pedidos = await pedidosDaComanda(fechamento.mesa, ate);

  const idsPedidos = pedidos.map((p) => p.id);
  const { data: itens, error: erroItens } = await db
    .from('csf_itens_pedido')
    .select('prato_id, nome_prato, opcoes, preco_unitario, quantidade, subtotal')
    .in('pedido_id', idsPedidos.length ? idsPedidos : [0])
    .order('id');
  if (erroItens) return Response.json({ erro: erroItens.message }, { status: 500 });

  let porcoes = {};
  try {
    porcoes = await porcoesDosPratos(itens.map((i) => i.prato_id));
  } catch {}

  const mapaItens = new Map();
  for (const item of itens) {
    const chave = `${item.nome_prato}|${item.opcoes || ''}|${item.preco_unitario}`;
    if (!mapaItens.has(chave)) {
      mapaItens.set(chave, {
        nome: item.nome_prato,
        porcao: porcoes[item.prato_id] || '',
        opcoes: item.opcoes || '',
        precoUnitario: item.preco_unitario,
        quantidade: 0,
        subtotal: 0,
      });
    }
    const acumulado = mapaItens.get(chave);
    acumulado.quantidade += item.quantidade;
    acumulado.subtotal += Number(item.subtotal);
  }

  const semTaxa = itens
    .filter((i) => !i.prato_id && i.nome_prato === EMBALAGEM.nome)
    .reduce((soma, i) => soma + Number(i.subtotal), 0);
  const taxaServico = calcularTaxaServico(Number(fechamento.subtotal), semTaxa);
  return Response.json({
    mesa: fechamento.mesa,
    criadoEm: fechamento.criado_em,
    incluiuServico: !!fechamento.incluiu_servico,
    itens: Array.from(mapaItens.values()),
    subtotal: Number(fechamento.subtotal),
    taxaServico,
    totalSemServico: Number(fechamento.subtotal),
    totalComServico: Number(fechamento.subtotal) + taxaServico,
  });
}
