// Busca os dados do mês para a conferência e aplica as correções que o dono confirmar ("cobrei certo").
// Antes de mudar uma conta, os valores antigos ficam guardados em csf_config (chave "ajuste_...").
import { supabaseAdmin } from './supabaseAdmin';
import { setConfig } from './config';
import { calcularTaxaServico } from './contas';
import { limitesMesBR } from './datas';
import { lerPagamentos, salvarPagamento } from './pagamentos';
import { conferir } from './conferencia';
import { embalagemPorPedido } from './embalagem';

const FOLGA_MS = 18 * 3600000;
const somar = (iso, ms) => new Date(new Date(iso).getTime() + ms).toISOString();
const arredondar = (v) => Math.round(v * 100) / 100;

export async function conferirMes(mes) {
  const { inicio, fim } = limitesMesBR(mes);
  const db = supabaseAdmin();
  const antes = somar(inicio, -FOLGA_MS);
  const [rPedidos, rContas, rConferidas] = await Promise.all([
    db.from('csf_pedidos').select('id, mesa, total, criado_em').neq('status', 'cancelado').gte('criado_em', antes).lt('criado_em', fim),
    db.from('csf_fechamentos').select('id, mesa, subtotal, concluido_em').eq('status', 'concluido').gte('concluido_em', antes).lt('concluido_em', somar(fim, FOLGA_MS)),
    db.from('csf_config').select('chave').like('chave', 'conferido_%'),
  ]);
  for (const r of [rPedidos, rContas, rConferidas]) if (r.error) throw r.error;
  const embalagens = await embalagemPorPedido(rPedidos.data.map((p) => p.id));
  return conferir({
    pedidos: rPedidos.data.map((p) => ({ ...p, semTaxa: embalagens.get(p.id) || 0 })),
    contas: rContas.data,
    de: inicio,
    ate: fim,
    conferidas: rConferidas.data.map((l) => l.chave.slice('conferido_'.length)),
  });
}

async function guardarAntes(id, dados) {
  await setConfig(`ajuste_${id}_${Date.now().toString(36)}`, JSON.stringify(dados));
}

// Conta cobrada com valor diferente dos pedidos
export async function corrigirConta(diferenca) {
  // cobrou a mais que os pedidos: o dinheiro é o que está na conta, só marca como conferida
  if (diferenca.pedidos < diferenca.cobrado) {
    await setConfig('conferido_' + diferenca.id, '1');
    return;
  }

  const db = supabaseAdmin();
  const { data: conta, error } = await db
    .from('csf_fechamentos')
    .select('id, subtotal, taxa_servico, total, incluiu_servico')
    .eq('id', diferenca.id)
    .maybeSingle();
  if (error) throw error;
  if (!conta) return;

  const subtotal = diferenca.pedidos;
  const taxa = conta.incluiu_servico ? calcularTaxaServico(subtotal, diferenca.semTaxa) : 0;
  const total = arredondar(subtotal + taxa);
  const pagamento = (await lerPagamentos([conta.id]))[conta.id] || null;
  await guardarAntes(conta.id, { subtotal: conta.subtotal, taxa_servico: conta.taxa_servico, total: conta.total, pagamento });

  const { error: erroGravar } = await db.from('csf_fechamentos').update({ subtotal, taxa_servico: taxa, total }).eq('id', conta.id);
  if (erroGravar) throw erroGravar;

  // a diferença entra na mesma forma de pagamento (na maior, se o pagamento foi dividido)
  if (pagamento) {
    const [maior] = Object.entries(pagamento).sort((a, b) => b[1] - a[1])[0];
    await salvarPagamento(conta.id, { ...pagamento, [maior]: arredondar(pagamento[maior] + total - Number(conta.total)) });
  }
}

// Pedidos que foram pagos mas ficaram sem conta concluída
export async function registrarConta(grupo) {
  if (grupo.aberta) return;
  const db = supabaseAdmin();
  const subtotal = grupo.valor;
  const taxa = calcularTaxaServico(subtotal, grupo.semTaxa);
  const valores = { subtotal, taxa_servico: taxa, incluiu_servico: true, total: arredondar(subtotal + taxa), status: 'concluido' };

  // se a conta tinha sido pedida e ficou esquecida, conclui ela mesma (para não ficar em dobro)
  const { data: pendentes, error } = await db
    .from('csf_fechamentos')
    .select('id, subtotal, taxa_servico, total, criado_em')
    .eq('mesa', grupo.mesa)
    .eq('status', 'pendente')
    .gte('criado_em', grupo.primeiro)
    .lt('criado_em', somar(grupo.primeiro, FOLGA_MS));
  if (error) throw error;
  const pendente = pendentes[0];

  if (pendente) {
    await guardarAntes(pendente.id, { ...pendente, status: 'pendente' });
    const concluidoEm = pendente.criado_em > grupo.quando ? pendente.criado_em : grupo.quando;
    const { error: e } = await db.from('csf_fechamentos').update({ ...valores, concluido_em: concluidoEm }).eq('id', pendente.id);
    if (e) throw e;
    return;
  }

  const { data: nova, error: erroNova } = await db
    .from('csf_fechamentos')
    .insert({ mesa: grupo.mesa, ...valores, criado_em: grupo.quando, concluido_em: grupo.quando })
    .select('id')
    .single();
  if (erroNova) throw erroNova;
  await guardarAntes(nova.id, { criadaPelaConferencia: true });
}
