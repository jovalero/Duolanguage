import type { Metadata } from 'next';
import { ComingSoonSection } from '@/components/ComingSoonSection';
import { loadNavHeaderData } from '@/lib/nav-server';
import { es } from '@/i18n/es';

export const metadata: Metadata = {
  title: es.comingSoon.sections.games.title,
};

export default async function JuegosPage() {
  const navData = await loadNavHeaderData();
  return <ComingSoonSection sectionKey="games" navData={navData} />;
}
