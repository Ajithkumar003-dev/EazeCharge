'use client'

import { useEffect, useRef } from 'react'
import { motion, useMotionValue, useTransform, animate } from 'framer-motion'
import { COLORS, VOLT_SCORE } from '@eazecharge/shared'

interface Props {
  score: number
  color: 'green' | 'yellow' | 'red'
  size?: 'sm' | 'md' | 'lg'
}

const sizeMap = {
  sm: { svgSize: 56, stroke: 4, fontSize: '14px', labelSize: '8px', cx: 28, cy: 28, r: 22 },
  md: { svgSize: 80, stroke: 6, fontSize: '20px', labelSize: '10px', cx: 40, cy: 40, r: 32 },
  lg: { svgSize: 120, stroke: 8, fontSize: '28px', labelSize: '12px', cx: 60, cy: 60, r: 48 },
}

const colorMap = {
  green:  COLORS.voltGreenScore,
  yellow: COLORS.voltYellow,
  red:    COLORS.voltRed,
}

export function VoltScoreGauge({ score, color, size = 'md' }: Props) {
  const { svgSize, stroke, fontSize, labelSize, cx, cy, r } = sizeMap[size]
  const hexColor = colorMap[color]
  const circumference = 2 * Math.PI * r
  // Draw 270° arc (missing 90° at the bottom)
  const arcLength = circumference * 0.75
  const motionScore = useMotionValue(0)

  useEffect(() => {
    const controls = animate(motionScore, score, { duration: 1.2, ease: 'easeOut' })
    return controls.stop
  }, [score, motionScore])

  const dashOffset = useTransform(
    motionScore,
    [0, 100],
    [arcLength, arcLength - (arcLength * score) / 100]
  )

  return (
    <div className="flex flex-col items-center gap-0.5 flex-shrink-0">
      <div className="relative" style={{ width: svgSize, height: svgSize }}>
        <svg width={svgSize} height={svgSize} viewBox={`0 0 ${svgSize} ${svgSize}`}>
          {/* Track */}
          <circle
            cx={cx} cy={cy} r={r}
            fill="none"
            stroke="rgba(255,255,255,0.08)"
            strokeWidth={stroke}
            strokeDasharray={`${arcLength} ${circumference}`}
            strokeDashoffset={0}
            strokeLinecap="round"
            transform={`rotate(135 ${cx} ${cy})`}
          />
          {/* Progress */}
          <motion.circle
            cx={cx} cy={cy} r={r}
            fill="none"
            stroke={hexColor}
            strokeWidth={stroke}
            strokeDasharray={`${arcLength} ${circumference}`}
            strokeDashoffset={dashOffset}
            strokeLinecap="round"
            transform={`rotate(135 ${cx} ${cy})`}
            style={{ filter: `drop-shadow(0 0 4px ${hexColor}80)` }}
          />
        </svg>
        {/* Center text */}
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span style={{ fontSize, fontWeight: 700, color: hexColor, lineHeight: 1 }}>
            {score.toFixed(0)}
          </span>
        </div>
      </div>
      <span style={{ fontSize: labelSize, color: hexColor, fontWeight: 600 }}>VoltScore</span>
    </div>
  )
}
