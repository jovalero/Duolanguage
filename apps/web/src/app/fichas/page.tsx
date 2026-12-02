import type { Metadata } from 'next';
import { ComingSoonSection } from '@/components/ComingSoonSection';
import { loadNavHeaderData } from '@/lib/nav-server';
import { es } from '@/i18n/es';

export const metadata: Metadata = {
  title: es.comingSoon.sections.cards.title,
};

export default async function FichasPage() {
  const navData = await loadNavHeaderData();
  return <ComingSoonSection sectionKey="cards" navData={navData} />;
}
