import { useEffect, useState } from "react";

export function useCountdown(deadline) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!deadline) return;
    function tick() {
      const time = Date.now();
      setNow(time);
      if (time >= deadline) clearInterval(timer);
    }
    const timer = setInterval(tick, 1000);
    tick();
    return () => clearInterval(timer);
  }, [deadline]);
  return deadline ? Math.max(0, Math.ceil((deadline - now) / 1000)) : 0;
}
