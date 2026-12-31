import GuardianRollout from "./GuardianRollout";
import { useState } from "react";
import { UserRoundPlus } from "lucide-react";
import { school } from "../../api/school.api";
import { ErrorMessage } from "../academic/AcademicCommon";
import { Dialog, Field, Load, Pager, Panel } from "./Common";
import { useSave, useSchool } from "./useSchool";

function ContactForm({ guardian, after, cancel, refresh }) {
  const save = useSave();
  const conflict = guardian && save.error?.status === 409;
  function submit(event) {
    event.preventDefault();
    if (save.isPending || conflict) return;
    const fields = new FormData(event.currentTarget);
    save.mutate(
      () => {
        const contact = Object.fromEntries([...fields].map(([key, value]) => [key, value.trim() || null]));
        if (!contact.first_name || !contact.last_name) throw Error("Enter both guardian names.");
        if (!contact.phone && !contact.email) throw Error("Provide a phone number or email.");
        if (!guardian) return school("guardians", contact);
        const changes = Object.fromEntries(
          Object.entries(contact).filter(([key, value]) => value !== (guardian[key] ?? null)),
        );
        if (!Object.keys(changes).length) throw Error("Change at least one contact detail.");
        return school(
          "guardians/" + guardian.id,
          { expected_version: guardian.version, ...changes },
          "patch",
        );
      },
      { onSuccess: after },
    );
  }
  return (
    <form onSubmit={submit} className="space-y-4">
      <fieldset disabled={save.isPending} className="min-w-0 space-y-4">
        <p className="rounded-xl bg-teal-50 p-3 text-teal-950">
          {guardian
            ? "Changes apply to all students sharing this contact. Verify the details before saving."
            : "This creates a separate contact, even if enrollment is cancelled. Portal access and student relationships require separate verification."}
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field
            label="Guardian first name"
            name="first_name"
            defaultValue={guardian?.first_name}
            maxLength={100}
          />
          <Field
            label="Guardian last name"
            name="last_name"
            defaultValue={guardian?.last_name}
            maxLength={100}
          />
        </div>
        <p>Provide a phone number, email or both.</p>
        <Field
          label="Phone"
          name="phone"
          type="tel"
          defaultValue={guardian?.phone ?? ""}
          maxLength={32}
          optional
        />
        <Field
          label="Email"
          name="email"
          type="email"
          defaultValue={guardian?.email ?? ""}
          maxLength={254}
          optional
        />
        <ErrorMessage error={save.error} />
        <div className="flex flex-wrap gap-2">
          {conflict ? (
            <button type="button" className="btn-secondary" onClick={refresh}>
              Discard draft and refresh contacts
            </button>
          ) : (
            <button className="btn-primary">
              {save.isPending ? "Saving…" : guardian ? "Update guardian" : "Save guardian"}
            </button>
          )}
          <button type="button" className="btn-secondary" onClick={cancel}>
            Cancel
          </button>
        </div>
      </fieldset>
    </form>
  );
}

export function GuardianChoice({ choose, admin = false, selectionOnly = false }) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [edit, setEdit] = useState(null);
  const [saved, setSaved] = useState(null);
  const ready = search.trim().length >= 2;
  const query = useSchool(
    "guardians?" + new URLSearchParams({ search: search.trim(), page, limit: 10 }),
    null,
    ready,
  );
  const close = () => setEdit(null);
  const form = edit && (
    <ContactForm
      guardian={edit.guardian}
      cancel={close}
      refresh={() => {
        close();
        query.refetch();
      }}
      after={(g) => {
        close();
        if (choose) choose(g);
        else setSaved(g);
      }}
    />
  );
  if (choose && form) return form;
  return (
    <div className="space-y-4">
      <p>
        Find a guardian first so siblings can share a contact. Use part of a name, a full email address or a
        phone number.
      </p>
      <Field
        label="Search guardians by name, phone or email"
        type="search"
        optional
        maxLength={100}
        value={search}
        onChange={(e) => {
          setSearch(e.target.value);
          setPage(1);
          setSaved(null);
        }}
      />
      {saved && (
        <p role="status" className="rounded-xl bg-teal-50 p-3 text-teal-950">
          Saved {saved.first_name} {saved.last_name} · {saved.phone || saved.email}
        </p>
      )}
      {!ready ? (
        <p>Enter at least two characters.</p>
      ) : (
        <Load query={query}>
          {({ guardians, has_more }) => (
            <>
              <div className={choose ? "space-y-2" : "grid gap-3 md:grid-cols-2"}>
                {guardians.map((g) =>
                  choose ? (
                    <button
                      className="block min-h-11 w-full rounded-xl border border-slate-200 p-3 text-left hover:bg-teal-50"
                      key={g.id}
                      onClick={() => choose(g)}
                    >
                      <strong>
                        {g.first_name} {g.last_name}
                      </strong>{" "}
                      · {g.phone || g.email}
                    </button>
                  ) : (
                    <article
                      key={g.id}
                      className="flex min-w-0 flex-wrap items-center gap-3 rounded-2xl border border-slate-200 p-4"
                    >
                      <div
                        className="grid size-11 place-items-center rounded-full bg-teal-50 font-semibold text-teal-800"
                        aria-hidden="true"
                      >
                        {g.first_name[0]}
                        {g.last_name[0]}
                      </div>
                      <div className="min-w-32 flex-1 wrap-anywhere">
                        <h3 className="font-semibold text-navy-900">
                          {g.first_name} {g.last_name}
                        </h3>
                        {g.phone && <p>{g.phone}</p>}
                        {g.email && <p>{g.email}</p>}
                      </div>
                      {admin && (
                        <button
                          className="btn-secondary"
                          aria-label={"Edit " + g.first_name + " " + g.last_name}
                          onClick={() => setEdit({ guardian: g })}
                        >
                          Edit
                        </button>
                      )}
                    </article>
                  ),
                )}
              </div>
              {!guardians.length && <p>No matching contacts.</p>}
              {(page > 1 || has_more) && <Pager page={page} setPage={setPage} hasNext={has_more} />}
              {!selectionOnly && <button className="btn-secondary inline-flex items-center gap-2" onClick={() => setEdit({})}>
                <UserRoundPlus size={17} aria-hidden="true" />
                Create guardian
              </button>}
            </>
          )}
        </Load>
      )}
      {form && (
        <Dialog title={edit.guardian ? "Edit guardian" : "New guardian"} onClose={close}>
          {form}
        </Dialog>
      )}
    </div>
  );
}

export function Guardians({ admin }) {
  const [rollout, show] = useState(false);
  if (admin && rollout) return <GuardianRollout picker={GuardianChoice} back={() => show(false)} />;
  return (
    <Panel title="Guardian contacts" action={admin && (
      <button className="btn-primary" onClick={() => show(true)}>Parent rollout</button>
    )}>
      <GuardianChoice admin={admin} />
    </Panel>
  );
}
