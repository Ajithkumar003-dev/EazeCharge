import { CONNECTOR_LABELS } from '@eazecharge/shared'
import type { Connector } from '@eazecharge/shared'

interface Props {
  connector: Connector
  showStatus?: boolean
  showPower?: boolean
}

const CONNECTOR_COLORS: Record<string, string> = {
  CCS2:      'bg-blue-500/20 text-blue-400 border-blue-500/30',
  CHAdeMO:   'bg-purple-500/20 text-purple-400 border-purple-500/30',
  AC_TYPE_2: 'bg-green-500/20 text-green-400 border-green-500/30',
  GB_T:      'bg-orange-500/20 text-orange-400 border-orange-500/30',
  BHARAT_AC: 'bg-cyan-500/20 text-cyan-400 border-cyan-500/30',
  BHARAT_DC: 'bg-teal-500/20 text-teal-400 border-teal-500/30',
}

export function ConnectorBadge({ connector, showStatus = false, showPower = false }: Props) {
  const colorClass = CONNECTOR_COLORS[connector.type] ?? 'bg-white/10 text-muted border-white/20'
  const label = CONNECTOR_LABELS[connector.type] ?? connector.type

  return (
    <span className={`text-xs font-semibold px-2 py-0.5 rounded-full border flex items-center gap-1 ${colorClass}`}>
      {showStatus && (
        <span className={`w-1.5 h-1.5 rounded-full ${
          connector.status === 'available' ? 'bg-charger-available' :
          connector.status === 'occupied' ? 'bg-charger-occupied' : 'bg-charger-offline'
        }`} />
      )}
      {label}
      {showPower && <span className="opacity-70">{connector.powerKw}kW</span>}
    </span>
  )
}
