import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import TelaLegada from '@/componentes/TelaLegada';

const AREAS = ['inicio', 'bloqueometro', 'homecare', 'monitoro', 'jurimetria'];  // as telas já portadas; as outras entram uma a uma

export function generateStaticParams() {
  return AREAS.map(area => ({ area }));
}

async function Conteudo({ params }: { params: Promise<{ area: string }> }) {
  const { area } = await params;
  if (!AREAS.includes(area)) notFound();
  return (
    <>
      <TelaLegada area={area} />
    </>
  );
}

export default function Area({ params }: { params: Promise<{ area: string }> }) {
  return <Suspense fallback={null}><Conteudo params={params} /></Suspense>;
}
