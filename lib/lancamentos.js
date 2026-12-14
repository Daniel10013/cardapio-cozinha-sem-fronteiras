// Lançamentos à mão (iFood, 99Food, encomendas). Ficam em csf_config, chave "lanc_<AAAA-MM>_<código>".
// "Excluir" só marca como excluído: nada é apagado do banco.
import { supabaseAdmin } from './supabaseAdmin';
import { getConfig, setConfig } from './config';

async function linhas(padrao) {
  const { data, error } = await supabaseAdmin().from('csf_config').select('chave, valor').like('chave', padrao);
  if (error) throw error;
  const lista = [];
  for (const linha of data) {
    try {
      const l = JSON.parse(linha.valor);
      if (!l.excluido) lista.push({ ...l, id: linha.chave });
    } catch {}
  }
  return lista;
}

export async function lerLancamentos(mes) {
  return (await linhas(`lanc_${mes}_%`)).sort((a, b) => b.data.localeCompare(a.data) || b.id.localeCompare(a.id));
}

export async function mesesComLancamento() {
  return (await linhas('lanc_%')).map((l) => l.data.slice(0, 7));
}

export async function criarLancamento({ data, origem, valor, obs }) {
  const codigo = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  await setConfig(`lanc_${data.slice(0, 7)}_${codigo}`, JSON.stringify({ data, origem, valor, obs }));
}

export async function excluirLancamento(id) {
  const atual = await getConfig(id);
  if (!atual) return false;
  await setConfig(id, JSON.stringify({ ...JSON.parse(atual), excluido: true }));
  return true;
}