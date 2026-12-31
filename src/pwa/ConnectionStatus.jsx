import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";

export default function ConnectionStatus() {
  const [offline, setOffline] = useState(() => !navigator.onLine);
  useEffect(() => {
    const disconnect = () => setOffline(true);
    const reconnect = () => {
      setOffline(false);
      window.dispatchEvent(new Event("refresh-access"));
    };
    window.addEventListener("online", reconnect);
    window.addEventListener("offline", disconnect);
    return () => {
      window.removeEventListener("online", reconnect);
      window.removeEventListener("offline", disconnect);
    };
  }, []);
  if (!offline) return null;
  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-3 top-[max(0.5rem,env(safe-area-inset-top))] z-[100] mx-auto flex max-w-lg items-center gap-3 rounded-xl bg-amber-100 px-4 py-3 text-sm font-medium text-amber-950 shadow-lg"
    >
      <WifiOff size={18} className="shrink-0" aria-hidden />
      You’re offline. Reconnect and check your records before trying to save again.
    </div>
  );
}
