// Forma de pagamento de cada conta fechada. Fica em csf_config (chave "pagto_<id da conta>"),
// assim não foi preciso mudar a estrutura do banco.
import { supabaseAdmin } from './supabaseAdmin';
import { setConfig } from './config';
import { FORMAS } from './formas';

const centavos = (v) => Math.round(Number(v) * 100);

// Confere o que veio do navegador: só formas conhecidas, valores positivos e soma igual ao total da conta.
export function validarPagamento(pagamento, total) {
  const limpo = {};
  let soma = 0;
  for (const [id] of FORMAS) {
    const c = centavos(pagamento?.[id] || 0);
    if (!Number.isFinite(c) || c < 0) return { erro: 'Valor de pagamento inválido.' };
    if (c > 0) {
      limpo[id] = c / 100;
      soma += c;
    }
  }
  if (soma !== centavos(total)) return { erro: 'A soma dos pagamentos é diferente do total da conta.' };
  return { pagamento: limpo };
}

export async function salvarPagamento(fechamentoId, pagamento) {
  await setConfig('pagto_' + fechamentoId, JSON.stringify(pagamento));
}

// Devolve { [fechamentoId]: { pix: 10, ... } }
export async function lerPagamentos(ids) {
  const resultado = {};
  for (let i = 0; i < ids.length; i += 100) {
    const chaves = ids.slice(i, i + 100).map((id) => 'pagto_' + id);
    const { data, error } = await supabaseAdmin().from('csf_config').select('chave, valor').in('chave', chaves);
    if (error) throw error;
    for (const linha of data) {
      try {
        resultado[linha.chave.slice(6)] = JSON.parse(linha.valor);
      } catch {}
    }
  }
  return resultado;
}
