'use client';

import { useEffect } from 'react';
import { ensureServiceWorkerRegistration } from '@/lib/push-notifications';
import { StudyTimerFloatingBar } from './StudyTimerFloatingBar';

export function GlobalStudyRuntime() {
  useEffect(() => {
    void ensureServiceWorkerRegistration();
  }, []);

  return <StudyTimerFloatingBar />;
}
