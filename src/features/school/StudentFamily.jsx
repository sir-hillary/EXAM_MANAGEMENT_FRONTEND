import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import client from "../../api/client";
import { school } from "../../api/school.api";
import { useAuth } from "../../context/AuthContext";
import StatusBadge from "../../components/ui/StatusBadge";
import AccessDialog from "../settings/AccessDialog";
import { guardianName, titles } from "../settings/accessLabels";
import { Check, Field, Load, Pager, SaveForm } from "./Common";
import { GuardianChoice } from "./Guardians";

const roles = {
  primary_payer: "Primary payer",
  emergency_contact: "Emergency contact",
  authorized_pickup: "Authorized pickup",
};

function AddRelationship({ student, close }) {
  const [guardian, choose] = useState(null);
  if (!guardian) return <GuardianChoice choose={choose} />;
  return (
    <SaveForm
      label="Request relationship"
      after={close}
      submit={(values) =>
        client.post("/identity/relationships", {
          guardian_id: guardian.id,
          learner_id: student.id,
          relationship_type: values.relationship_type.trim(),
          reason: values.reason.trim(),
        })
      }
    >
      <div className="rounded-xl bg-slate-50 p-3">
        <strong>
          {guardian.first_name} {guardian.last_name} · {guardian.phone || guardian.email}
        </strong>
        <p>
          Link to {student.first_name} {student.last_name} ({student.admission_number}). A separate
          verification is required before access is granted.
        </p>
        <button className="btn-secondary mt-2" type="button" onClick={() => choose(null)}>
          Change guardian
        </button>
      </div>
      <Field label="Relationship to student" name="relationship_type" maxLength={100} />
      <Field label="Reason for request" name="reason" maxLength={500} />
    </SaveForm>
  );
}

function RelationshipHistory({ id }) {
  const { user } = useAuth();
  const [page, setPage] = useState(1);
  const [target, setTarget] = useState(null);
  const params = { learner_id: id, page, limit: 10 };
  const query = useQuery({
    queryKey: ["identity", user.id, "relationships", params],
    retry: false,
    gcTime: 0,
    queryFn: async () => (await client.get("/identity/relationships", { params })).data,
  });
  return (
    <section className="space-y-3">
      <h3 className="font-semibold text-navy-900">Relationship requests and access</h3>
      <Load query={query}>
        {({ data, meta }) => (
          <>
            {!data.length && <p>No relationship requests on this page.</p>}
            {data
              .filter((r) => r.learner_id === id)
              .map((row) => (
                <article className="rounded-xl border border-slate-200 p-3 space-y-2" key={row.id}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong>
                      {guardianName(row)} · {row.relationship_type}
                    </strong>
                    <StatusBadge status={row.status} />
                  </div>
                  <p className="text-xs text-slate-600">
                    {row.updated_at?.slice(0, 10)} {row.revocation_reason || row.rejection_reason}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {(row.status === "PENDING"
                      ? ["verify", "reject"]
                      : row.status === "VERIFIED"
                        ? ["revoke"]
                        : []
                    ).map((action) => (
                      <button
                        key={action}
                        className={action === "verify" ? "btn-primary" : "btn-secondary"}
                        onClick={() => setTarget({ row, action })}
                      >
                        {titles[action]}
                      </button>
                    ))}
                  </div>
                </article>
              ))}
            {(page > 1 || meta.total_pages > 1) && (
              <Pager page={page} setPage={setPage} hasNext={page < meta.total_pages} />
            )}
          </>
        )}
      </Load>
      {target && (
        <AccessDialog
          kind="relationships"
          target={target}
          close={() => setTarget(null)}
          done={() => setTarget(null)}
        />
      )}
    </section>
  );
}

export default function StudentFamily({ student }) {
  const [adding, setAdding] = useState(false);
  const payer = student.guardians.find((g) => g.primary_payer);
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold text-navy-900">Family contacts</h3>
        <button className="btn-secondary" onClick={() => setAdding(!adding)}>
          {adding ? "Cancel request" : "Add guardian"}
        </button>
      </div>
      {adding ? (
        <AddRelationship student={student} close={() => setAdding(false)} />
      ) : (
        <>
          {!student.guardians.length ? (
            <p>No active verified guardians.</p>
          ) : (
            <>
              <p className="rounded-xl bg-teal-50 p-3 text-teal-950">
                {payer
                  ? `Primary payer: ${payer.first_name} ${payer.last_name}. Select another guardian as primary payer to switch in one step.`
                  : "No primary payer assigned."}{" "}
                These roles apply only to this student.
              </p>
              <div className="grid items-start gap-3 sm:grid-cols-2">
                {student.guardians.map((g) => (
                  <GuardianRoles
                    key={[student.id, payer?.relationship_id, g.relationship_id, ...Object.keys(roles).map((k) => g[k])].join("-")}
                    student={student}
                    guardian={g}
                    payer={payer}
                  />
                ))}
              </div>
            </>
          )}
          <RelationshipHistory id={student.id} />
        </>
      )}
    </>
  );
}

function GuardianRoles({ student, guardian, payer }) {
  const cache = useQueryClient();
  const { user } = useAuth();
  const [primary, setPrimary] = useState(!!guardian.primary_payer);
  const changed = primary !== !!guardian.primary_payer;
  const child = student.first_name + " " + student.last_name;
  const name = guardian.first_name + " " + guardian.last_name;
  const message = !changed ? undefined : primary
    ? `Make ${name} the primary payer for ${child}${payer ? " in place of " + payer.first_name + " " + payer.last_name : ""}?`
    : `Remove ${name} as primary payer for ${child}? This leaves the student without a primary payer.`;
  return (
    <article className="min-w-0 rounded-xl border border-slate-200 p-3 break-words">
      <SaveForm
        label={changed ? "Confirm payer change" : "Save guardian roles"}
        confirm={message}
        submit={async (values) => {
          try {
            return await school(
              "students/" + student.id + "/guardians/" + guardian.relationship_id + "/roles",
              {
                primary_payer: primary,
                emergency_contact: !!values.emergency_contact,
                authorized_pickup: !!values.authorized_pickup,
                expected_primary_relationship_id: payer?.relationship_id ?? null,
              },
              "put",
            );
          } catch (error) {
            if (error.status === 409 || error.status === 404) {
              await cache.invalidateQueries({
                queryKey: ["school", user.id ?? user.email, "students/" + student.id],
              });
            }
            throw error;
          }
        }}
      >
        <h4 className="font-semibold">{name} · {guardian.relationship_type}</h4>
        {guardian.phone && <p>{guardian.phone}</p>}
        {guardian.email && <p>{guardian.email}</p>}
        <Check label={roles.primary_payer} checked={primary} onChange={(e) => setPrimary(e.target.checked)} />
        {message && <p role="status" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-950">{message}</p>}
        <Check label={roles.emergency_contact} name="emergency_contact" defaultChecked={guardian.emergency_contact} />
        <Check label={roles.authorized_pickup} name="authorized_pickup" defaultChecked={guardian.authorized_pickup} />
      </SaveForm>
    </article>
  );
}
