'use client'

import { useEffect } from 'react'
import { settleDeviceTimeZone } from './device-timezone-store'

/**
 * Gives a new account the timezone of this device. In the shell and not on Home, because a new user may land on another
 * page first. Shows nothing. `userEmail` is missing on loading and error screens, which do nothing.
 */
export function DeviceTimeZone({ userEmail }: { userEmail?: string }) {
  useEffect(() => {
    if (userEmail) void settleDeviceTimeZone(userEmail)
  }, [userEmail])
  return null
}
