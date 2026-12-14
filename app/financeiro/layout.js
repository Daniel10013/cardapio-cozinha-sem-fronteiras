// Página particular do dono: não aparece em buscas
export const metadata = {
  title: 'Financeiro — Cozinha Sem Fronteiras',
  robots: { index: false, follow: false },
};

export default function FinanceiroLayout({ children }) {
  return children;
}
