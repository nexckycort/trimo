import { mobile } from '@e2e-dev/mobile'
import type { E2EConfig } from 'e2e'

export default {
  targets: [
    {
      name: 'android',
      engine: mobile({ platform: 'android', device: process.env.E2E_DEVICE }),
      app: { bundleId: 'com.vornway.trimo2' },
    },
    {
      name: 'ios',
      engine: mobile({ platform: 'ios', device: process.env.E2E_DEVICE }),
      app: { bundleId: 'com.vornway.trimo' },
    },
  ],
  workers: 1,
  timeout: 180_000,
  actionTimeout: 15_000,
  assertionTimeout: 10_000,
  reporters: ['list', 'junit'],
} satisfies E2EConfig
