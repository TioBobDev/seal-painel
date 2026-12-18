import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Painel SEAL',
    short_name: 'SEAL',
    description: 'Indicadores do SEAL (PGE-MT) em modo leitura.',
    lang: 'pt-BR',
    id: '/',
    start_url: '/painel/inicio',
    scope: '/',
    display: 'standalone',
    background_color: '#F4F7F7',
    theme_color: '#0B2A2E',
    icons: [
      { src: '/icone-180.png', sizes: '180x180', type: 'image/png' },
      { src: '/icone-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    ],
  };
}
