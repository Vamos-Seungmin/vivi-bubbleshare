import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { createFixture } from "./test-api-fixture.mjs";

let fixture, spec;
const validator = new Ajv2020({ strict: false, allErrors: true });
addFormats(validator);
const documentId = "https://vivi.test/api/openapi.json";
const escapePointer = (value) =>
  value.replaceAll("~", "~0").replaceAll("/", "~1");

before(async () => {
  fixture = await createFixture();
  spec = await (await fetch(fixture.origin + "/api/openapi.json")).json();
  assert.equal(spec.openapi, "3.1.0");
  validator.addSchema(spec, documentId);
});
after(async () => {
  if (fixture) await fixture.close();
});

function checkSchema(method, path, status, payload) {
  const response =
    spec.paths[path]?.[method.toLowerCase()]?.responses?.[status];
  assert.ok(
    response?.content?.["application/json"]?.schema,
    method + " " + path + " lacks status " + status,
  );
  const pointer =
    "#/paths/" +
    escapePointer(path) +
    "/" +
    method.toLowerCase() +
    "/responses/" +
    status +
    "/content/application~1json/schema";
  const validate = validator.getSchema(documentId + pointer);
  assert.ok(validate, pointer);
  assert.ok(validate(payload), JSON.stringify(validate.errors));
}

async function call(method, endpoint, path, expected, body) {
  const response = await fetch(fixture.origin + endpoint, {
    method,
    headers: body === undefined ? {} : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  assert.match(response.headers.get("content-type") || "", /application\/json/);
  const value = await response.json();
  assert.ok(
    [expected].flat().includes(response.status),
    method +
      " " +
      endpoint +
      " → " +
      response.status +
      " " +
      JSON.stringify(value).slice(0, 600),
  );
  checkSchema(method, path, response.status, value);
  return { status: response.status, data: value };
}

const topics = "/api/topics",
  topic = "/api/topics/{topic_id}",
  rec = "/api/recommendations/{recommendation_id}";
const actions = "/api/actions",
  action = "/api/actions/{action_id}",
  obs = "/api/observations",
  observation = "/api/observations/{observation_id}";
const analyze = "/api/analyses",
  usage = "/api/usage";

test("Scalar loads the local reference and browser bundle; response schemas reject malformed payloads", async () => {
  const docs = await fetch(fixture.origin + "/docs");
  assert.equal(docs.status, 200);
  assert.match(await docs.text(), /\/docs\/assets\/standalone\.esm\.js/);
  const assets = await fetch(fixture.origin + "/docs/assets/standalone.esm.js");
  assert.equal(assets.status, 200);
  assert.ok((await assets.arrayBuffer()).byteLength > 5000);
  assert.throws(() =>
    checkSchema("GET", actions, 200, [{ title: "missing required fields" }]),
  );
});

test("15 topics, first round scope, evidence counts, and filtered 2/3/5 failed observations", async () => {
  const { data: list } = await call("GET", topics, topics, 200);
  assert.equal(list.length, 15);
  const { data: first } = await call(
    "GET",
    topics + "?current_round=SNAP-1&channel=Gemini",
    topics,
    200,
  );
  assert.equal(first.length, 15);
  assert.ok(
    first.every(
      (t) =>
        t.baseline_round === null &&
        t.delta_pp === null &&
        t.channel === "Gemini",
    ),
  );
  const { data: firstDetail } = await call(
    "GET",
    topics + "/scale?current_round=SNAP-1&channel=Gemini",
    topic,
    200,
  );
  assert.deepEqual(
    first.find((t) => t.topic_id === "scale").current,
    firstDetail.current,
  );
  const { data: valid } = await call("GET", obs + "?included=true", obs, 200);
  assert.equal(valid.length, 430);
  assert.equal(valid.filter((row) => row.mentioned).length, 136);
  for (const [filter, ids] of [
    ["", ["OBS0187", "OBS0296", "OBS0305", "OBS0311", "OBS0317"]],
    ["&source_snapshot_id=SNAP-1", ["OBS0187", "OBS0296"]],
    ["&source_snapshot_id=SNAP-2", ["OBS0305", "OBS0311", "OBS0317"]],
  ]) {
    const { data: rows } = await call(
      "GET",
      obs + "?collection_status=failed" + filter,
      obs,
      200,
    );
    assert.deepEqual(rows.map((r) => r.observation_id).sort(), ids);
  }
  const { data: failed } = await call(
    "GET",
    obs + "/OBS0187",
    observation,
    200,
  );
  assert.equal(failed.included, false);
  assert.ok(
    !failed.response_text &&
      failed.mentions.length === 0 &&
      failed.citations.length === 0,
  );
  const { data: empty } = await call(
    "GET",
    obs + "?search=VIVI-NO-SUCH-TEXT",
    obs,
    200,
  );
  assert.deepEqual(empty, []);
});

test("invalid path, URL, state, dates and unknown ids return declared 400 / 404 responses", async () => {
  const missing = randomUUID();
  await call("GET", actions + "/bad-id", action, 400);
  await call("GET", actions + "/" + missing, action, 404);
  await call("GET", "/api/recommendations/" + missing, rec, 404);
  await call("GET", obs + "/OBS9999", observation, 404);
  await call("GET", topics + "/absent", topic, 404);
  await call("GET", obs + "?included=no", obs, 400);
  await call(
    "GET",
    obs + "?current_round=SNAP-1&source_snapshot_id=SNAP-2",
    obs,
    400,
  );
  await call("GET", obs + "?collection_status=bogus", obs, 400);
  await call("GET", actions + "?status=todo&status=applied", actions, 400);
  await call("PATCH", actions + "/" + missing, action, 400, {
    status: "archived",
  });
  await call("PATCH", actions + "/" + missing, action, 400, {
    status: "applied",
  });
  await call("PATCH", actions + "/" + missing, action, 400, {
    status: "applied",
    applied_at: "2026-02-30T00:00:00Z",
  });
  for (const invalid of [
    "ftp://elsewhere.example/x",
    "https:missing-slashes",
    "/relative",
  ]) {
    await call("POST", actions, actions, 400, {
      recommendation_id: missing,
      title: "테스트",
      target_url: invalid,
    });
  }
  await call("POST", actions, actions, 400, {
    recommendation_id: missing,
    title: "  ",
  });
  await call("POST", actions, actions, 404, {
    recommendation_id: missing,
    title: "테스트",
  });
  await call("PATCH", actions + "/" + missing, action, 404, {
    title: "미등록 작업",
  });
  const malformed = await fetch(fixture.origin + actions, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{",
  });
  assert.equal(malformed.status, 400);
  checkSchema("POST", actions, 400, await malformed.json());
});

test("Q068 evidence survives edits, failed write retry, repeat submission and a new server process", async () => {
  const { data: analysis } = await call("POST", analyze, analyze, 200, {
    topic_id: "lead",
  });
  assert.equal(analysis.decision, "generated");
  const { data: lead } = await call("GET", topics + "/lead", topic, 200);
  const chosen = lead.recommendations.find(
    (option) => option.evidence_refs.question_id === "Q068",
  );
  assert.ok(chosen, "Missing second lead recommendation");
  const { data: original } = await call(
    "GET",
    "/api/recommendations/" + chosen.recommendation_id,
    rec,
    200,
  );
  const references = original.evidence_refs;
  for (const [side, expectedObservation, expectedCitation] of [
    ["baseline", "OBS0405", "C00975"],
    ["current", "OBS0408", "C00983"],
  ]) {
    assert.equal(references[side].observation_id, expectedObservation);
    assert.ok(references[side].citation_ids.includes(expectedCitation));
    const { data: source } = await call(
      "GET",
      obs + "/" + expectedObservation,
      observation,
      200,
    );
    assert.equal(source.question_id, "Q068");
    assert.ok(source.citations.some((c) => c.citation_id === expectedCitation));
  }
  const payload = {
    recommendation_id: chosen.recommendation_id,
    title: "Q068 근거를 대조합니다",
    target_url: "https://orbitcrm.example/features",
  };
  await fixture.db.query(
    "ALTER TABLE actions RENAME TO actions_unavailable_for_test",
  );
  try {
    await call("POST", actions, actions, 500, payload);
  } finally {
    await fixture.db.query(
      "ALTER TABLE actions_unavailable_for_test RENAME TO actions",
    );
  }
  const results = await Promise.all(
    [1, 2].map(() => call("POST", actions, actions, [200, 201], payload)),
  );
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 201]);
  assert.equal(results[0].data.action_id, results[1].data.action_id);
  const endpoint = actions + "/" + results[0].data.action_id;
  await call("PATCH", endpoint, action, 200, {
    title: "Q068 설정 체크리스트 검수",
    target_url: null,
    status: "in_progress",
  });
  const appliedAt = new Date().toISOString();
  for (let i = 0; i < 2; i++)
    await call("PATCH", endpoint, action, 200, {
      status: "applied",
      applied_at: appliedAt,
    });
  await call("PATCH", endpoint, action, 409, { status: "in_progress" });
  await fixture.restart();
  const { data: detail } = await call("GET", endpoint, action, 200);
  assert.equal(detail.title, "Q068 설정 체크리스트 검수");
  assert.equal(detail.status, "applied");
  assert.equal(detail.target_url, null);
  assert.equal(Date.parse(detail.applied_at), Date.parse(appliedAt));
  assert.deepEqual(detail.recommendation, original);
  assert.equal(
    detail.events.filter((e) => e.event_type === "created").length,
    1,
  );
  assert.equal(
    detail.events.filter((e) => e.event_type === "status_changed").length,
    2,
  );
  const { data: applied } = await call(
    "GET",
    actions + "?status=applied",
    actions,
    200,
  );
  assert.ok(applied.some((item) => item.action_id === detail.action_id));
});

test("analysis requests reuse identical evidence, enforce monthly capacity and leave warm reads available", async () => {
  const { data: initial } = await call("GET", usage, usage, 200);
  assert.equal(initial.limit, 48);
  let generated = 0,
    waiting = 0,
    warm;
  for (const channel of ["Perplexity", "Gemini", "ChatGPT", undefined]) {
    const suffix = channel ? "?channel=" + channel : "";
    const { data: summaries } = await call("GET", topics + suffix, topics, 200);
    for (const row of summaries) {
      if (
        !row.pairs ||
        !(
          row.delta_pp < 0 || row.current.mentioned < row.current.eligible * 0.5
        )
      )
        continue;
      const body = {
        topic_id: row.topic_id,
        channel,
        current_round: "SNAP-2",
        baseline_round: "SNAP-1",
      };
      const { data: result } = await call(
        "POST",
        analyze,
        analyze,
        [200, 202],
        body,
      );
      if (result.decision === "waiting") {
        assert.equal(result.analysis_id, null);
        waiting++;
        break;
      }
      if (result.decision === "generated") {
        generated++;
        warm = { body, id: result.analysis_id };
      }
    }
    if (waiting) break;
  }
  assert.ok(generated > 0 && warm, "Expected a newly generated scope");
  assert.equal(
    waiting,
    1,
    "Expected the next cold scope to wait when the budget is spent",
  );
  const { data: reused } = await call("POST", analyze, analyze, 200, warm.body);
  assert.deepEqual(reused, { decision: "reused", analysis_id: warm.id });
  const { data: end } = await call("GET", usage, usage, 200);
  assert.equal(end.generated, end.limit);
});
