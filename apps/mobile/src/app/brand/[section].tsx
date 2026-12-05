import { Redirect, useLocalSearchParams } from 'expo-router'
import { BrandSectionScreen } from '@/brand/brand-section-screen'
import { isBrandSection } from '@/brand/brand-sections'

export default function BrandSectionRoute() {
  const params = useLocalSearchParams<{ section: string }>()
  if (!isBrandSection(params.section)) return <Redirect href='/brand' />
  return <BrandSectionScreen section={params.section} />
}
