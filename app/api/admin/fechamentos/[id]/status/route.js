import { requireAuth } from '@/lib/auth';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { enfileirarAgradecimento, acordarWorker } from '@/lib/whatsapp';
import { emitir } from '@/lib/eventos';
import { normalizarMesa } from '@/lib/contas';
import { validarPagamento, salvarPagamento } from '@/lib/pagamentos';

export async function PATCH(request, { params }) {
  const naoAutenticado = await requireAuth();
  if (naoAutenticado) return naoAutenticado;

  const { id } = await params;
  const body = await request.json().catch(() => ({}));
  const { status } = body || {};
  if (!['pendente', 'concluido'].includes(status)) {
    return Response.json({ erro: 'Status inválido.' }, { status: 400 });
  }

  // "Concluído" libera a mesa/comanda para o próximo cliente.
  const db = supabaseAdmin();
  const { data: anterior } = await db.from('csf_fechamentos').select('status').eq('id', id).maybeSingle();

  // Forma de pagamento (e se pagou os 10%) informados ao concluir, conferidos antes de fechar a conta
  let valores = {};
  if (status === 'concluido' && body.pagamento) {
    const { data: conta } = await db.from('csf_fechamentos').select('subtotal, taxa_servico, total').eq('id', id).maybeSingle();
    if (!conta) return Response.json({ erro: 'Conta não encontrada.' }, { status: 404 });
    let total = Number(conta.total);
    if (typeof body.comServico === 'boolean') {
      const centavos = (v) => Math.round(v * 100) / 100;
      const subtotal = Number(conta.subtotal);
      // entrou pedido enquanto a janela estava aberta: não fecha com o valor antigo
      if (body.consumo !== undefined && centavos(Number(body.consumo)) !== centavos(subtotal)) {
        return Response.json({ erro: 'Esta conta mudou (entrou ou saiu um item). Feche a janela e clique em Concluído de novo.' }, { status: 409 });
      }
      // a conta aberta já guarda os 10% certos (sem a embalagem)
      const taxaCheia = body.comServico ? Number(conta.taxa_servico) : 0;
      // o que o cliente pagou de verdade (pode ser diferente da conta: desconto, arredondamento)
      total = body.valorPago === undefined ? centavos(subtotal + taxaCheia) : centavos(Number(body.valorPago));
      if (!(total > 0 && total <= 100000)) return Response.json({ erro: 'Digite o valor pago.' }, { status: 400 });
      const taxa = Math.max(0, Math.min(taxaCheia, centavos(total - subtotal)));
      valores = { incluiu_servico: body.comServico, taxa_servico: taxa, total };
    }
    const conferido = validarPagamento(body.pagamento, total);
    if (conferido.erro) return Response.json({ erro: conferido.erro }, { status: 400 });
    try {
      await salvarPagamento(Number(id), conferido.pagamento);
    } catch (err) {
      return Response.json({ erro: err.message }, { status: 500 });
    }
  }

  const concluidoEm = status === 'concluido' ? new Date().toISOString() : null;
  const { data: fechamento, error } = await db
    .from('csf_fechamentos')
    .update({ status, concluido_em: concluidoEm, ...valores })
    .eq('id', id)
    .select('id, mesa, criado_em')
    .maybeSingle();
  if (error) return Response.json({ erro: error.message }, { status: 500 });

  // Conta paga e concluída: se o cliente deixou o WhatsApp, a mensagem de agradecimento entra na fila.
  // (Uma falha aqui nunca atrapalha o fechamento da conta.)
  let whatsapp = null;
  if (status === 'concluido' && anterior?.status !== 'concluido' && fechamento) {
    try {
      whatsapp = await enfileirarAgradecimento(fechamento);
      if (whatsapp?.enfileirada) acordarWorker();
    } catch {
      whatsapp = { enfileirada: false, motivo: 'erro' };
    }
  }

  if (fechamento) emitir('comanda', { mesa: normalizarMesa(fechamento.mesa) });
  return Response.json({ ok: true, whatsapp });
}
