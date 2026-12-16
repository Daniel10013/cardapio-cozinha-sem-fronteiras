// A equipe lança embalagem numa comanda (o cliente não tem como adicionar).
// Body: { mesa, quantidade }
import { requireAuth } from '@/lib/auth';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { normalizarMesa, pedidosDaComanda, atualizarFechamentoPendente } from '@/lib/contas';
import { EMBALAGEM } from '@/lib/formas';
import { emitir } from '@/lib/eventos';

const erro = (mensagem, status) => Response.json({ erro: mensagem }, { status });

export async function POST(request) {
  const naoAutenticado = await requireAuth();
  if (naoAutenticado) return naoAutenticado;

  const body = await request.json().catch(() => ({}));
  const mesa = normalizarMesa(body?.mesa);
  const quantidade = Number(body?.quantidade);
  if (!mesa) return erro('Informe a mesa ou comanda.', 400);
  if (!Number.isInteger(quantidade) || quantidade < 1 || quantidade > 20) return erro('Quantidade inválida.', 400);

  try {
    // Entra no último pedido da comanda: não vira pedido novo nem toca o alarme da cozinha.
    const pedido = (await pedidosDaComanda(mesa)).at(-1);
    if (!pedido) return erro('Não há pedidos abertos nesta comanda.', 400);

    const db = supabaseAdmin();
    const subtotal = EMBALAGEM.preco * quantidade;
    const { error } = await db.from('csf_itens_pedido').insert([
      {
        pedido_id: pedido.id,
        prato_id: null,
        nome_prato: EMBALAGEM.nome,
        opcoes: '',
        opcoes_ids: '',
        observacao: '',
        preco_unitario: EMBALAGEM.preco,
        quantidade,
        subtotal,
      },
    ]);
    if (error) throw error;
    const total = Math.round((Number(pedido.total) + subtotal) * 100) / 100;
    const { error: erroTotal } = await db.from('csf_pedidos').update({ total }).eq('id', pedido.id);
    if (erroTotal) throw erroTotal;

    await atualizarFechamentoPendente(mesa);
    emitir('comanda', { mesa });
    return Response.json({ ok: true, valor: subtotal });
  } catch (err) {
    return erro(err.message, 500);
  }
}
