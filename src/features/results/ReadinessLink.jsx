import { useState } from "react";
export default function ReadinessLink({ exam, classId }) {
  const [status, setStatus] = useState("");
  const url = window.location.origin + "/readiness?" + new URLSearchParams({ examinationId: exam, classId });
  return (
    <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
      <div>
        <h2 className="font-semibold">Class readiness link</h2>
        <p className="text-sm text-slate-600">
          For authorized staff. Sharing the link does not grant access.
        </p>
      </div>
      <button
        type="button"
        className="btn-secondary"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url);
            setStatus("Copied readiness link.");
          } catch {
            setStatus(url);
          }
        }}
      >
        Copy readiness link
      </button>
      {status && (
        <p role="status" className="w-full break-all">
          {status}
        </p>
      )}
    </section>
  );
}
