import { Download, Smartphone } from "lucide-react";
import { useSchoolBrand } from "../schoolConfig";
import { install, useInstallState } from "./install";

export default function InstallApp() {
  const state = useInstallState();
  const { name, logo } = useSchoolBrand();
  if (state === "installed") return null;
  return (
    <section className="mt-5 space-y-3 rounded-2xl border border-teal-100 bg-teal-50 p-4 text-sm text-teal-950">
      <div className="flex items-center gap-3">
        {logo ? (
          <img className="size-10 rounded-lg bg-white object-contain" alt="" src={logo} />
        ) : (
          <Smartphone aria-hidden size={24} className="shrink-0" />
        )}
        <div className="min-w-0">
          <h2 className="font-semibold">School app</h2>
          <p className="wrap-anywhere">{name}</p>
        </div>
      </div>
      <p>Open the portal from your home screen. You’ll need internet to use school services.</p>
      {state === "accepted" ? (
        <p role="status">Installation requested. Look for the app on your device.</p>
      ) : state === "available" || state === "prompting" ? (
        <button
          type="button"
          className="btn-primary inline-flex min-h-11 items-center gap-2"
          disabled={state === "prompting"}
          onClick={install}
        >
          <Download size={17} aria-hidden />
          Install app
        </button>
      ) : (
        <details open={state === "failed"}>
          <summary className="cursor-pointer py-2 font-semibold">How to install</summary>
          <ul className="list-disc space-y-2 pl-5">
            <li>
              <strong>iPhone or iPad</strong> — In Safari, tap Share, then Add to Home Screen. Choose Open as
              Web App if shown.
            </li>
            <li>
              <strong>Android</strong> — Open the browser menu and select Install app or Add to Home screen.
            </li>
            <li>
              <strong>Computer</strong> — Look for the install option in the address bar or browser menu.
            </li>
          </ul>
          <p className="mt-2">If installation isn’t available, keep using the portal in your browser.</p>
        </details>
      )}
    </section>
  );
}
