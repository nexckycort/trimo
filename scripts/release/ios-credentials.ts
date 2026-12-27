import { createPrivateKey, sign } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { $ } from 'bun'

const BUNDLE_ID = 'com.vornway.trimo'
const REPO = 'nexckycort/trimo'

const env = (name: string) => {
  const value = process.env[name]
  if (!value) throw new Error(`Set ${name}`)
  return value
}

const keyId = env('ASC_KEY_ID')
const issuerId = env('ASC_ISSUER_ID')
const privateKey = createPrivateKey(
  await Bun.file(env('ASC_API_KEY_PATH')).text()
)

const token = () => {
  const now = Math.floor(Date.now() / 1000)
  const encode = (value: object) =>
    Buffer.from(JSON.stringify(value)).toString('base64url')
  const unsigned = `${encode({ alg: 'ES256', kid: keyId, typ: 'JWT' })}.${encode({ iss: issuerId, iat: now, exp: now + 600, aud: 'appstoreconnect-v1' })}`
  return `${unsigned}.${sign('sha256', Buffer.from(unsigned), { key: privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`
}

const asc = async (route: string, body?: object) => {
  const response = await fetch(
    `https://api.appstoreconnect.apple.com${route}`,
    {
      method: body ? 'POST' : 'GET',
      headers: {
        authorization: `Bearer ${token()}`,
        'content-type': 'application/json',
      },
      body: body && JSON.stringify(body),
    }
  )
  const json = await response.json()
  if (!response.ok)
    throw new Error(
      `${route}: ${response.status} ${JSON.stringify(json.errors)}`
    )
  return json.data
}

const dir = await mkdtemp(path.join(tmpdir(), 'trimo-ios-'))
try {
  const file = (name: string) => path.join(dir, name)

  const [existing] = await asc(`/v1/bundleIds?filter[identifier]=${BUNDLE_ID}`)
  const bundleId =
    existing ??
    (await asc('/v1/bundleIds', {
      data: {
        type: 'bundleIds',
        attributes: { identifier: BUNDLE_ID, name: 'Trimo', platform: 'IOS' },
      },
    }))

  await $`openssl req -new -newkey rsa:2048 -nodes -keyout ${file('dist.key')} -out ${file('dist.csr')} -subj /CN=Trimo/C=US`.quiet()
  const certificate = await asc('/v1/certificates', {
    data: {
      type: 'certificates',
      attributes: {
        certificateType: 'DISTRIBUTION',
        csrContent: await Bun.file(file('dist.csr')).text(),
      },
    },
  })
  await Bun.write(
    file('dist.cer'),
    Buffer.from(certificate.attributes.certificateContent, 'base64')
  )

  const profile = await asc('/v1/profiles', {
    data: {
      type: 'profiles',
      attributes: {
        name: `Trimo App Store ${new Date().toISOString().slice(0, 10)}`,
        profileType: 'IOS_APP_STORE',
      },
      relationships: {
        bundleId: { data: { type: 'bundleIds', id: bundleId.id } },
        certificates: { data: [{ type: 'certificates', id: certificate.id }] },
      },
    },
  })

  const password = crypto.randomUUID()
  await $`openssl x509 -inform der -in ${file('dist.cer')} -out ${file('dist.pem')}`.quiet()
  // -legacy: the macOS keychain can't import a .p12 encrypted with OpenSSL 3's default AES.
  await $`openssl pkcs12 -export -legacy -inkey ${file('dist.key')} -in ${file('dist.pem')} -out ${file('dist.p12')} -passout env:P12_PASSWORD`
    .env({ ...process.env, P12_PASSWORD: password })
    .quiet()

  const secrets = {
    IOS_DIST_P12: Buffer.from(
      await Bun.file(file('dist.p12')).arrayBuffer()
    ).toString('base64'),
    IOS_DIST_P12_PASSWORD: password,
    IOS_PROVISIONING_PROFILE: profile.attributes.profileContent,
  }
  for (const [name, value] of Object.entries(secrets)) {
    await $`gh secret set ${name} -R ${REPO} < ${new Response(value)}`
  }

  console.log(
    `Team ${bundleId.attributes.seedId}: certificate ${certificate.id} and profile ${profile.id}, valid until ${certificate.attributes.expirationDate}`
  )
} finally {
  await rm(dir, { recursive: true, force: true })
}
