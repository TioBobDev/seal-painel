import type { Metadata, Viewport } from 'next';
import Abas from '../componentes/Abas';
import InstalarPwa from '../componentes/InstalarPwa';
import '../estilos/app.css';
import '../estilos/bloqueometro.css';
import '../estilos/homecare.css';
import '../estilos/monitoro.css';
import '../estilos/painel.css';

export const metadata: Metadata = {
  title: 'Painel SEAL',
  description: 'Indicadores do SEAL (PGE-MT) em modo leitura.',
  appleWebApp: { capable: true, title: 'SEAL', statusBarStyle: 'default' },
  icons: { icon: '/icone-180.png', apple: '/icone-180.png' },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#0B2A2E',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>
        {children}
        <Abas />
        <InstalarPwa />
      </body>
    </html>
  );
}
