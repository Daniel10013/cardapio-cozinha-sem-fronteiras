// Formas de pagamento (usado no navegador e no servidor)
export const FORMAS = [
  ['dinheiro', 'Dinheiro'],
  ['pix', 'Pix'],
  ['debito', 'Débito'],
  ['credito', 'Crédito'],
];

const moeda = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

// { pix: 50 } -> "Pix"; { pix: 30, dinheiro: 20 } -> "Dinheiro R$ 20,00 + Pix R$ 30,00"
export function textoPagamento(pagamento) {
  const usadas = FORMAS.filter(([id]) => pagamento?.[id] > 0);
  if (!usadas.length) return 'Não informado';
  if (usadas.length === 1) return usadas[0][1];
  return usadas.map(([id, nome]) => `${nome} ${moeda(pagamento[id])}`).join(' + ');
}

// Vendas de fora do sistema, lançadas à mão no financeiro
export const ORIGENS = [
  ['ifood', 'iFood'],
  ['99food', '99Food'],
  ['encomenda', 'Encomenda do site'],
];

// aceita "10", "10,50", "1.250,00" ou "10.50"
export function lerValor(texto) {
  let t = String(texto || '').trim();
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  const n = Number(t);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0;
}
// Embalagem para levar o resto da comida (não paga os 10% de serviço)
export const EMBALAGEM = { nome: 'Embalagem para viagem', preco: 2 };
