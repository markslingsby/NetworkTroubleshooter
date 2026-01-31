import { useState, useCallback } from 'react';
import { getConnectionType } from '@/services/networkTests';
import { getLocationWithTimeout } from '@/services/location';
import { submitOutageReport } from '@/services/supabase';
import type { OutageReportInput } from '@/types';

export function useOutageReport() {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const reportOutage = useCallback(
    async (
      issueType: 'complete_outage' | 'intermittent' | 'slow',
      ispName?: string,
      ssid?: string
    ): Promise<boolean> => {
      setIsSubmitting(true);
      setError(null);
      setSuccess(false);

      try {
        // Check current connection - should be on cellular for failover
        const connectionType = await getConnectionType();
        const reportedVia = connectionType === 'cellular' ? 'cellular' : 'wifi';

        // If not on cellular, warn but allow report anyway
        if (connectionType !== 'cellular' && connectionType !== 'wifi') {
          setError('No network connection available to submit report');
          return false;
        }

        // Get location
        const location = await getLocationWithTimeout(10000);

        // Prepare report
        const report: OutageReportInput = {
          issueType,
          ispName,
          ssid,
          location: location
            ? { latitude: location.latitude, longitude: location.longitude }
            : undefined,
        };

        // Submit report
        const submitted = await submitOutageReport(report, reportedVia);

        if (submitted) {
          setSuccess(true);
          return true;
        } else {
          setError('Failed to submit report. Please try again.');
          return false;
        }
      } catch (err) {
        console.error('Error reporting outage:', err);
        setError('An error occurred. Please try again.');
        return false;
      } finally {
        setIsSubmitting(false);
      }
    },
    []
  );

  const reset = useCallback(() => {
    setError(null);
    setSuccess(false);
    setIsSubmitting(false);
  }, []);

  return {
    reportOutage,
    isSubmitting,
    error,
    success,
    reset,
  };
}

// Hook to detect if WiFi appears down and cellular is available
export function useWifiFailover() {
  const [wifiDown, setWifiDown] = useState(false);
  const [canReportViaCellular, setCanReportViaCellular] = useState(false);

  const checkFailover = useCallback(async () => {
    const connectionType = await getConnectionType();

    // WiFi is "down" if we're connected via cellular but were expecting WiFi
    // This is a simplified check - in production, you'd track previous connection state
    if (connectionType === 'cellular') {
      setCanReportViaCellular(true);
      // Check if WiFi was previously connected (would need to track state)
      // For now, we just indicate cellular is available for reporting
    } else if (connectionType === 'none') {
      setWifiDown(true);
      setCanReportViaCellular(false);
    } else {
      setWifiDown(false);
      setCanReportViaCellular(false);
    }

    return {
      wifiDown: connectionType === 'none',
      canReportViaCellular: connectionType === 'cellular',
      connectionType,
    };
  }, []);

  return {
    wifiDown,
    canReportViaCellular,
    checkFailover,
  };
}
