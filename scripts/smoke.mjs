const BASE = process.env.BASE_URL ?? "http://127.0.0.1:4011";
let cookie = "";
let failures = 0;

function check(name, cond, extra = "") {
  if (cond) {
    console.log(`  ok  ${name}`);
  } else {
    failures += 1;
    console.error(`FAIL  ${name} ${extra}`);
  }
}

async function req(method, path, body) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const setCookie = res.headers.get("set-cookie");
  if (setCookie) cookie = setCookie.split(";")[0];
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* keep null */ }
  return { status: res.status, json, text };
}

function assertNoLeak(name, text) {
  check(`${name}: no secret leakage`, !/passwordHash|JWT_SECRET|MONGODB_URI|at .*\(.*:\d+:\d+\)/.test(text));
}

async function main() {
  console.log(`Smoke against ${BASE}`);

  // Health
  let r = await req("GET", "/api/health");
  check("health 200", r.status === 200 && r.json?.data?.status === "healthy", `got ${r.status}`);

  // Unauthenticated guards
  r = await req("GET", "/api/auth/me");
  check("me unauthenticated returns {user:null} 200", r.status === 200 && r.json?.data?.user === null, `got ${r.status}`);
  r = await req("GET", "/api/bootstrap");
  check("bootstrap unauthenticated 401", r.status === 401, `got ${r.status}`);

  // Login (demo)
  r = await req("POST", "/api/auth/login", { email: "demo@donezo.example.test", password: "Demo1234!" });
  check("login demo 200 + cookie", r.status === 200 && cookie.startsWith("donezo_session="), `got ${r.status}`);
  check("login returns karma user", r.json?.data?.user?.karmaLevel !== undefined && r.json?.data?.user?.streak >= 1);
  assertNoLeak("login", r.text);

  // Wrong password
  const savedCookie = cookie;
  cookie = "";
  r = await req("POST", "/api/auth/login", { email: "demo@donezo.example.test", password: "wrong-password" });
  check("wrong password 401", r.status === 401, `got ${r.status}`);
  cookie = savedCookie;

  // Register duplicate + weak
  r = await req("POST", "/api/auth/register", { name: "Dup", email: "demo@donezo.example.test", password: "password123" });
  check("duplicate register 409", r.status === 409, `got ${r.status}`);
  r = await req("POST", "/api/auth/register", { name: "Weak", email: "weak@donezo.example.test", password: "short" });
  check("weak password 400", r.status === 400, `got ${r.status}`);

  // Bootstrap shape
  r = await req("GET", "/api/bootstrap");
  check("bootstrap 200", r.status === 200);
  const boot = r.json?.data;
  check("bootstrap has >=3 projects", (boot?.projects?.length ?? 0) >= 3, `got ${boot?.projects?.length}`);
  check("bootstrap has labels", (boot?.labels?.length ?? 0) >= 5);
  check("bootstrap has sections", (boot?.sections?.length ?? 0) >= 5);
  check("bootstrap members include collaborators", (boot?.members?.length ?? 0) >= 3);

  // Create project + section
  r = await req("POST", "/api/projects", { name: "Smoke Project", color: "#246fe0" });
  check("create project 201", r.status === 201, `got ${r.status} ${r.text}`);
  const projectId = r.json?.data?.project?.id;
  r = await req("POST", `/api/projects/${projectId}/sections`, { name: "Smoke Section" });
  check("create section 201", r.status === 201, `got ${r.status}`);
  const sectionId = r.json?.data?.section?.id;
  r = await req("POST", `/api/projects/${projectId}/sections`, { name: "Smoke Section" });
  check("duplicate section 409", r.status === 409, `got ${r.status}`);

  // Create task in project/section
  r = await req("POST", "/api/tasks", { title: "Smoke task alpha", projectId, sectionId, priority: 1, dueAt: new Date().toISOString() });
  check("create task 201", r.status === 201, `got ${r.status} ${r.text}`);
  const taskId = r.json?.data?.task?.id;

  // Subtask
  r = await req("POST", `/api/tasks/${taskId}/subtasks`, { title: "Smoke subtask" });
  check("create subtask 201", r.status === 201, `got ${r.status}`);
  const subtaskId = r.json?.data?.task?.id;
  r = await req("POST", `/api/tasks/${subtaskId}/subtasks`, { title: "Nested too deep" });
  check("subtask of subtask 400", r.status === 400, `got ${r.status}`);

  // Comment
  r = await req("POST", `/api/tasks/${taskId}/comments`, { body: "Smoke comment" });
  check("create comment 201", r.status === 201, `got ${r.status}`);
  r = await req("GET", `/api/tasks/${taskId}/comments`);
  check("list comments 200 with 1", r.status === 200 && r.json?.data?.comments?.length === 1);

  // Recurring task: complete advances
  const tomorrow = new Date(Date.now() + 86400000).toISOString();
  r = await req("POST", "/api/tasks", { title: "Smoke recurring", projectId, priority: 2, dueAt: tomorrow, recurrence: { freq: "daily", interval: 1 } });
  const recurringId = r.json?.data?.task?.id;
  check("create recurring task 201", r.status === 201);
  r = await req("POST", `/api/tasks/${recurringId}/complete`);
  check("complete recurring 200", r.status === 200, `got ${r.status}`);
  check("recurring next occurrence created", Boolean(r.json?.data?.nextOccurrence?.id));
  check("karma points awarded", (r.json?.data?.pointsAwarded ?? 0) > 0);
  const nextDue = r.json?.data?.nextOccurrence?.dueAt;
  check("next occurrence due +1 day", nextDue && Math.abs(new Date(nextDue).getTime() - new Date(tomorrow).getTime() - 86400000) < 5000, `got ${nextDue}`);
  r = await req("POST", `/api/tasks/${recurringId}/complete`);
  check("double complete 409", r.status === 409, `got ${r.status}`);

  // Reopen
  r = await req("POST", `/api/tasks/${recurringId}/reopen`);
  check("reopen 200", r.status === 200, `got ${r.status}`);

  // Label filter
  r = await req("POST", "/api/labels", { name: "smoke-label", color: "#808080" });
  const labelId = r.json?.data?.label?.id;
  check("create label 201", r.status === 201);
  r = await req("POST", "/api/tasks", { title: "Smoke labelled task", labelIds: [labelId] });
  check("create labelled task 201", r.status === 201);
  r = await req("GET", `/api/tasks?labelId=${labelId}`);
  check("label filter returns task", r.status === 200 && r.json?.data?.tasks?.some((t) => t.title === "Smoke labelled task"));

  // Today view
  r = await req("GET", "/api/tasks?view=today");
  check("today view 200", r.status === 200 && Array.isArray(r.json?.data?.tasks));
  check("today includes seeded overdue/today tasks", r.json?.data?.tasks?.length >= 3, `got ${r.json?.data?.tasks?.length}`);

  // Upcoming view
  r = await req("GET", "/api/tasks?view=upcoming");
  check("upcoming view 200", r.status === 200 && Array.isArray(r.json?.data?.tasks));

  // Search safety
  r = await req("GET", `/api/tasks?q=${encodeURIComponent(".*")}`);
  check("search .* is literal (no wildcard dump)", r.status === 200 && (r.json?.data?.tasks?.length ?? 99) < 5, `got ${r.json?.data?.tasks?.length}`);
  r = await req("GET", `/api/tasks?q=${encodeURIComponent("Smoke task")}`);
  check("search hit", r.json?.data?.tasks?.some((t) => t.title.includes("Smoke task")));

  // Pagination clamp
  r = await req("GET", "/api/tasks?limit=9999");
  check("limit clamp 200", r.status === 200);

  // Completed + cursor
  r = await req("GET", "/api/tasks?view=completed&limit=5");
  check("completed view 200", r.status === 200 && r.json?.data?.tasks?.length >= 5);
  const cursor = r.json?.meta?.nextCursor;
  check("completed has nextCursor", Boolean(cursor));
  if (cursor) {
    r = await req("GET", `/api/tasks?view=completed&limit=5&cursor=${encodeURIComponent(cursor)}`);
    check("completed page 2 200", r.status === 200 && r.json?.data?.tasks?.length >= 1);
  }

  // NL parse endpoint
  r = await req("POST", "/api/parse", { text: "Call Sam tomorrow at 9am p1 @work every Monday" });
  check("parse endpoint 200", r.status === 200, `got ${r.status}`);
  check("parse extracts priority/label/recurrence", r.json?.data?.priority === 1 && r.json?.data?.labels?.includes("work") && r.json?.data?.recurrence?.freq === "weekly");

  // Focus flow
  r = await req("POST", "/api/focus", { taskId, plannedMinutes: 25 });
  check("focus start 201", r.status === 201, `got ${r.status} ${r.text}`);
  const focusId = r.json?.data?.session?.id;
  r = await req("POST", "/api/focus", { plannedMinutes: 25 });
  check("second focus 409", r.status === 409, `got ${r.status}`);
  r = await req("POST", `/api/focus/${focusId}/complete`, { actualMinutes: 25 });
  check("focus complete 200 + points", r.status === 200 && (r.json?.data?.pointsAwarded ?? 0) > 0, `got ${r.status}`);

  // Stats + weekly + activity
  r = await req("GET", "/api/stats");
  check("stats 200", r.status === 200 && r.json?.data?.completed >= 10, `got ${JSON.stringify(r.json?.data)}`);
  r = await req("GET", "/api/stats?kind=weekly");
  check("weekly review 200 with series", r.status === 200 && r.json?.data?.series?.length === 14 && r.json?.data?.totalCompletions > 0);
  r = await req("GET", "/api/stats?kind=activity");
  check("activity 200", r.status === 200 && Array.isArray(r.json?.data?.activity));

  // Karma reflects completions
  r = await req("GET", "/api/auth/me");
  check("me karma increased", (r.json?.data?.user?.karmaPoints ?? 0) > 0 && r.json?.data?.user?.streak >= 1);

  // Ownership hiding: bogus project id -> 404
  r = await req("GET", "/api/projects/64b64c2f4f1a2b3c4d5e6f70");
  check("unknown project 404 (hidden)", r.status === 404, `got ${r.status}`);

  // Validation edges
  r = await req("POST", "/api/tasks", { title: "" });
  check("empty title 400", r.status === 400);
  r = await req("PATCH", `/api/tasks/${taskId}`, {});
  check("empty PATCH 400", r.status === 400);
  r = await req("PATCH", `/api/tasks/${taskId}`, { ownerId: "64b64c2f4f1a2b3c4d5e6f70" });
  check("locked field PATCH 400", r.status === 400);
  assertNoLeak("final", r.text);

  // Cleanup smoke artifacts
  await req("DELETE", `/api/tasks/${taskId}`);
  await req("DELETE", `/api/projects/${projectId}`);
  await req("DELETE", `/api/labels/${labelId}`);

  // Logout then reuse -> 401 on bootstrap
  r = await req("POST", "/api/auth/logout");
  check("logout 200", r.status === 200);
  cookie = "";
  r = await req("GET", "/api/bootstrap");
  check("bootstrap after logout 401", r.status === 401);

  if (failures > 0) {
    console.error(`\nSMOKE FAILED: ${failures} assertion(s)`);
    process.exit(1);
  }
  console.log("\nSMOKE PASSED");
}

main().catch((err) => {
  console.error("Smoke crashed:", err);
  process.exit(1);
});
