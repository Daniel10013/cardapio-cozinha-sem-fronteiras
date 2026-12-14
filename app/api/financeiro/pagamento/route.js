// O dono marca ou corrige a forma de pagamento de uma conta já fechada. Body: { id, pagamento }
import { requireFinanceiro } from '@/lib/financeiro-auth';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { validarPagamento, salvarPagamento } from '@/lib/pagamentos';

export async function POST(request) {
  const naoAutenticado = await requireFinanceiro();
  if (naoAutenticado) return naoAutenticado;

  const body = await request.json().catch(() => ({}));
  const id = Number(body?.id);
  if (!Number.isInteger(id)) return Response.json({ erro: 'Dados inválidos.' }, { status: 400 });

  const { data: conta, error } = await supabaseAdmin().from('csf_fechamentos').select('total').eq('id', id).maybeSingle();
  if (error) return Response.json({ erro: error.message }, { status: 500 });
  if (!conta) return Response.json({ erro: 'Conta não encontrada.' }, { status: 404 });

  const conferido = validarPagamento(body.pagamento, conta.total);
  if (conferido.erro) return Response.json({ erro: conferido.erro }, { status: 400 });
  await salvarPagamento(id, conferido.pagamento);
  return Response.json({ ok: true });
}
