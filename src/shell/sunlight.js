import { useEffect, useState } from 'react';
import { angleOfMinute, minuteOfDay, pointAt } from '../utils/dayDial';

/** The current time, refreshed on the minute and whenever the app comes back. */
export const useMinute = () => {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer;
    const wait = () => { timer = window.setTimeout(tick, 60050 - (Date.now() % 60000)); };
    const tick = () => { setNow(new Date()); window.clearTimeout(timer); wait(); };
    const onVisible = () => { if (!document.hidden) tick(); };
    wait();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);
  return now;
};

/** One light for the whole app: every raised piece casts its shadow away from now. */
export const Sunlight = () => {
  const now = useMinute();
  useEffect(() => {
    const sun = pointAt(1, angleOfMinute(minuteOfDay(now)));
    document.documentElement.style.setProperty('--sun-x', sun.x.toFixed(3));
    document.documentElement.style.setProperty('--sun-y', sun.y.toFixed(3));
  }, [now]);
  return null;
};
