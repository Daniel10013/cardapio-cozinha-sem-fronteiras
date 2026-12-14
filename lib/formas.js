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
