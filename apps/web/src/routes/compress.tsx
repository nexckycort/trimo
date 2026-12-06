import { createFileRoute } from '@tanstack/react-router'
import { CompressPage } from '@/compress/compress-page'

export const Route = createFileRoute('/compress')({ component: CompressPage })
