import SessionControl from "./SessionControl";
import StaffAccess from "./StaffAccess";
import { canManage } from "./accessRules";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ContactRound, UsersRound } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import client from "../../api/client";
import AccessDialog from "./AccessDialog";
import { fullName, guardianName, learnerName, titles, isFamily } from "./accessLabels";
import Pagination from "../../components/ui/Pagination";
import Tabs from "../../components/ui/Tabs";
import ManagementDirectory from "../academic/ManagementDirectory";

const tabs = [
  { key: "learners", label: "Learners" },
  { key: "guardians", label: "Guardians" },
  { key: "relationships", label: "Family access" },
];
function actions(kind, r) {
  if (isFamily(kind))
    return r.status === "PENDING" ? ["verify", "reject"] : r.status === "VERIFIED" ? ["revoke"] : [];
  if (!r.account_id) return ["link"];
  return [
    r.account_is_active ? "deactivate" : "activate",
    "relink",
    ...(kind === "learners" ? ["revoke"] : []),
  ];
}

function Accounts({ kind }) {
  const { user } = useAuth();
  const layout = useState(true);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [target, choose] = useState(null);
  const [message, announce] = useState("");
  const family = isFamily(kind);
  const params = {
    page,
    limit: 20,
    ...(search.trim() ? { search: search.trim() } : {}),
    ...(status ? { [family ? "status" : "linkage"]: status } : {}),
  };
  const query = useQuery({
    queryKey: ["identity", user?.id, kind, params],
    gcTime: 0,
    retry: false,
    queryFn: async () => (await client.get("/identity/" + kind, { params })).data,
  });
  const columns = family
    ? [
        { key: "name", header: "Guardian", render: guardianName },
        { key: "learner", header: "Learner", render: learnerName },
        { key: "relationship_type", header: "Relationship" },
        { key: "status", header: "Status" },
      ]
    : [
        { key: "name", header: "Name", render: fullName },
        ...(kind === "learners"
          ? [{ key: "admission_number", header: "Admission" }]
          : [{ key: "email", header: "Contact email" }]),
        { key: "is_active", header: "Profile", render: (r) => (r.is_active ? "Active" : "Inactive") },
        { key: "account_email", header: "Login email", render: (r) => r.account_email || "—" },
        {
          key: "account_id",
          header: "Login",
          render: (r) => (!r.account_id ? "Unlinked" : r.account_is_active ? "Enabled" : "Disabled"),
        },
      ];
  return (
    <section className="settings-box space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <label>
          Search {family ? "family links" : kind}
          <input
            className="input-field"
            type="search"
            maxLength={120}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </label>
        <label>
          {family ? "Relationship status" : "Login status"}
          <select
            className="input-field"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All</option>
            {(family
              ? ["PENDING", "VERIFIED", "REJECTED", "REVOKED"]
              : ["linked", "unlinked", "active", "inactive"]
            ).map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </label>
      </div>
      {message && (
        <p role="status" className="text-teal-800">
          {message}
        </p>
      )}
      {query.isLoading && <p role="status">Loading directory…</p>}
      {query.isError && (
        <p role="alert">
          {query.error.message}{" "}
          <button className="btn-secondary" onClick={() => query.refetch()}>
            Retry
          </button>
        </p>
      )}
      {query.isSuccess && (
        <>
          <ManagementDirectory
            layout={layout}
            icon={family ? UsersRound : ContactRound}
            primary="name"
            data={query.data.data}
            meta={query.data.meta}
            columns={columns}
            reset={
              (search || status) &&
              (() => {
                setPage(1);
                setStatus("");
                setSearch("");
              })
            }
            actions={(row) => <>
              {actions(kind, row).map((action) => (
                <button
                  className="btn-secondary"
                  key={action}
                  onClick={() => {
                    announce("");
                    choose({ row, action });
                  }}
                >
                  {titles[action]}
                </button>
              ))}
              {!family && row.account_id && row.account_is_active &&
                <SessionControl target={row.account_id} name={fullName(row)} />}
            </>}
          />
          <Pagination page={page} setPage={setPage} meta={query.data.meta} />
        </>
      )}
      {target && (
        <AccessDialog
          kind={kind}
          target={target}
          close={() => choose(null)}
          done={() => {
            choose(null);
            announce("Access updated.");
          }}
        />
      )}
    </section>
  );
}

export default function UserManagement() {
  const { access, accessQuery } = useAuth();
  const staff = canManage(access);
  const [tab, set] = useState("learners");
  return (
    <div className="settings-home space-y-4">
      <header className="settings-banner">
        <p>School administration</p>
        <h1>User management</h1>
      </header>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p>Manage staff responsibilities, sign-in links and family access.</p>
        <Link to="/teaching/teachers" className="btn-secondary">
          Teacher accounts and invitations
        </Link>
      </div>
      {accessQuery?.isError && (
        <p role="alert">
          Staff access unavailable.{" "}
          <button className="btn-secondary" onClick={() => accessQuery.refetch()}>
            Retry
          </button>
        </p>
      )}
      <Tabs
        tabs={staff ? [...tabs, { key: "staff", label: "Staff access" }] : tabs}
        active={tab === "staff" && !staff ? "learners" : tab}
        onChange={set}
        ariaLabel="Account directories"
      />
      {tab === "staff" && staff ? (
        <StaffAccess />
      ) : (
        <Accounts key={tab} kind={tab === "staff" ? "learners" : tab} />
      )}
    </div>
  );
}
