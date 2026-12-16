// "Cobrei certo": corrige os registros apontados na conferência.
// Body: { mes, conta: id } | { mes, grupo: chave } | { mes, todas: true }
// Os valores são recalculados aqui no servidor; o navegador só diz qual linha.
import { requireFinanceiro } from '@/lib/financeiro-auth';
import { mesValido } from '@/lib/datas';
import { conferirMes, corrigirConta, registrarConta } from '@/lib/conferencia-banco';

export async function POST(request) {
  const naoAutenticado = await requireFinanceiro();
  if (naoAutenticado) return naoAutenticado;

  const body = await request.json().catch(() => ({}));
  if (!mesValido(body?.mes)) return Response.json({ erro: 'Dados inválidos.' }, { status: 400 });

  try {
    const { diferentes, semConta } = await conferirMes(body.mes);
    const contas = body.todas ? diferentes : diferentes.filter((c) => c.id === body.conta);
    const grupos = (body.todas ? semConta : semConta.filter((g) => g.chave === body.grupo)).filter((g) => !g.aberta);
    if (!contas.length && !grupos.length) return Response.json({ erro: 'Nada para corrigir. Atualize a página.' }, { status: 404 });

    for (const c of contas) await corrigirConta(c);
    for (const g of grupos) await registrarConta(g);
    return Response.json({ ok: true, corrigidos: contas.length + grupos.length });
  } catch (err) {
    return Response.json({ erro: err.message }, { status: 500 });
  }
}
