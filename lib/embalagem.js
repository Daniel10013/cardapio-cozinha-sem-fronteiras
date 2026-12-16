// Embalagem para levar o resto da comida. Entra na comanda como um item sem prato
// e fica fora dos 10% de serviço.
import { supabaseAdmin } from './supabaseAdmin';
import { EMBALAGEM } from './formas';

// Map pedidoId -> quanto daquele pedido é embalagem
export async function embalagemPorPedido(idsPedidos) {
  const mapa = new Map();
  for (let i = 0; i < idsPedidos.length; i += 200) {
    const { data, error } = await supabaseAdmin()
      .from('csf_itens_pedido')
      .select('pedido_id, prato_id, subtotal')
      .eq('nome_prato', EMBALAGEM.nome)
      .in('pedido_id', idsPedidos.slice(i, i + 200));
    if (error) throw error;
    for (const item of data) {
      if (item.prato_id) continue; // um prato do cardápio com o mesmo nome paga os 10% normalmente
      mapa.set(item.pedido_id, (mapa.get(item.pedido_id) || 0) + Number(item.subtotal));
    }
  }
  return mapa;
}
