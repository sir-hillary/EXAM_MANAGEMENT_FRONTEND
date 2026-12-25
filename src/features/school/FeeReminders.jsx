import { Panel, Load } from "./Common";
import { useSchool, useSave } from "./useSchool";
import { school } from "../../api/school.api";
import { ErrorMessage } from "../academic/AcademicCommon";

export default function FeeReminders() {
  const preview = useSchool("finance/reminders/preview");
  const save = useSave();
  const busy = save.isPending || preview.isFetching;
  return (
    <Panel
      title="Guardian fee reminders"
      action={
        <button
          className="btn-secondary"
          disabled={busy}
          onClick={() => {
            save.reset();
            preview.refetch();
          }}
        >
          Refresh preview
        </button>
      }
    >
      <p>
        Verified primary payers receive a private notice in their school inbox. Siblings share one reminder.
        The server controls the automatic schedule and cooldown.
      </p>
      <Load query={preview}>
        {({ recipients, learners }) => (
          <>
            <div className="rounded-lg bg-blue-50 p-4">
              <strong className="text-lg">{recipients} eligible guardians</strong>
              <p>{learners} students with qualifying balances</p>
            </div>
            <p>Eligibility is checked again at send time. The final count can change.</p>
            <button
              className="btn-primary"
              disabled={!recipients || busy || save.isError}
              onClick={() => {
                if (
                  window.confirm(
                    "Send inbox reminders to all currently eligible guardians? Preview count " +
                      recipients +
                      ".",
                  )
                )
                  save.mutate(() => school("finance/reminders/send", { confirm: true }));
              }}
            >
              {save.isPending ? "Sending…" : "Send reminders now"}
            </button>
          </>
        )}
      </Load>
      <ErrorMessage error={save.error} />
      {save.isError && <p>Check the audit log and refresh the preview before retrying.</p>}
      {save.data && (
        <p role="status">
          Reminders sent · {save.data.recipients} · Students covered · {save.data.learners}
        </p>
      )}
    </Panel>
  );
}
