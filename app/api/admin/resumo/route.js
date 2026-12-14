import { requireAuth } from '@/lib/auth';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { limitesMesBR, mesValido } from '@/lib/datas';

export async function GET(request) {
  const naoAutenticado = await requireAuth();
  if (naoAutenticado) return naoAutenticado;

  const { searchParams } = new URL(request.url);
  const mes = searchParams.get('mes');
  if (mes && !mesValido(mes)) return Response.json({ erro: 'Mês inválido.' }, { status: 400 });
  const db = supabaseAdmin();

  // Só a quantidade de pedidos: os valores de vendas ficam no financeiro (/financeiro), que tem senha própria.
  // Pedidos cancelados não entram na contagem.
  let query = db.from('csf_pedidos').select('id').neq('status', 'cancelado');
  if (mes) {
    const { inicio, fim } = limitesMesBR(mes);
    query = query.gte('criado_em', inicio).lt('criado_em', fim);
  }

  const { data: pedidos, error } = await query;
  if (error) return Response.json({ erro: error.message }, { status: 500 });

  return Response.json({ totalPedidos: pedidos.length });
}
