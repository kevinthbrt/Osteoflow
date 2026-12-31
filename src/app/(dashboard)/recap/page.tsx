import { YearRecapStory } from '@/components/recap/year-recap-story'

export default async function RecapPage({ searchParams }: { searchParams: Promise<{ annee?: string }> }) {
  const { annee } = await searchParams
  return <YearRecapStory year={annee ? Number(annee) || null : null} />
}
