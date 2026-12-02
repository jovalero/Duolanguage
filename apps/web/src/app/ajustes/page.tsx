import type { Metadata } from 'next';
import { ComingSoonSection } from '@/components/ComingSoonSection';
import { loadNavHeaderData } from '@/lib/nav-server';
import { es } from '@/i18n/es';

export const metadata: Metadata = {
  title: es.comingSoon.sections.settings.title,
};

export default async function AjustesPage() {
  const navData = await loadNavHeaderData();
  return <ComingSoonSection sectionKey="settings" navData={navData} />;
}
