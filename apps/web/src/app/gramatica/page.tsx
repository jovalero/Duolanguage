import type { Metadata } from 'next';
import { ComingSoonSection } from '@/components/ComingSoonSection';
import { loadNavHeaderData } from '@/lib/nav-server';
import { es } from '@/i18n/es';

export const metadata: Metadata = {
  title: es.comingSoon.sections.grammar.title,
};

export default async function GramaticaPage() {
  const navData = await loadNavHeaderData();
  return <ComingSoonSection sectionKey="grammar" navData={navData} />;
}
