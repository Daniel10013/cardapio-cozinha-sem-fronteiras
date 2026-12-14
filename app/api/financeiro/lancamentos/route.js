// Lançar ou excluir uma venda de fora do sistema.
// Body: { data: 'AAAA-MM-DD', origem, valor, obs } ou { excluir: id }
import { requireFinanceiro } from '@/lib/financeiro-auth';
import { criarLancamento, excluirLancamento } from '@/lib/lancamentos';
import { ORIGENS } from '@/lib/formas';

const erro = (mensagem, status = 400) => Response.json({ erro: mensagem }, { status });

export async function POST(request) {
  const naoAutenticado = await requireFinanceiro();
  if (naoAutenticado) return naoAutenticado;

  const body = await request.json().catch(() => ({}));
  try {
    if (body?.excluir) {
      if (!/^lanc_\d{4}-\d{2}_[a-z0-9]+$/.test(body.excluir)) return erro('Dados inválidos.');
      if (!(await excluirLancamento(body.excluir))) return erro('Lançamento não encontrado.', 404);
      return Response.json({ ok: true });
    }

    const data = String(body?.data || '');
    const dataReal = /^20\d{2}-\d{2}-\d{2}$/.test(data) && !Number.isNaN(Date.parse(data)) && new Date(data).toISOString().startsWith(data);
    if (!dataReal) return erro('Escolha a data.');
    if (!ORIGENS.some(([id]) => id === body.origem)) return erro('Escolha de onde veio a venda.');
    const valor = Math.round(Number(body.valor) * 100) / 100;
    if (!(valor > 0 && valor <= 1000000)) return erro('Digite um valor válido.');

    await criarLancamento({ data, origem: body.origem, valor, obs: String(body.obs || '').trim().slice(0, 120) });
    return Response.json({ ok: true });
  } catch (err) {
    return erro(err.message, 500);
  }
}