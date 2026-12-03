import { TOOLS } from './registry'

const HOSTS = TOOLS.flatMap((tool) =>
  tool.host ? [{ id: tool.id, Host: tool.host }] : []
)

export function ToolHosts() {
  return HOSTS.map((host) => <host.Host key={host.id} />)
}
