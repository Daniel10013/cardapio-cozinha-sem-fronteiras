import { temSenhaFinanceiro, financeiroAutenticado } from '@/lib/financeiro-auth';

export const dynamic = 'force-dynamic';

export async function GET() {
  const [temSenha, autenticado] = await Promise.all([temSenhaFinanceiro(), financeiroAutenticado()]);
  return Response.json({ temSenha, autenticado: temSenha && autenticado });
}
