import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { Client } from "pg";
import {
  MONTHLY_SET_LIMIT,
  monthlyCosts,
  weeklyCollections,
} from "../src/domain/cost";
import type { Scope } from "../src/domain/types";
import pricing from "../VIVI_MVP_Sample_Dataset/pricing_assumptions.json";

async function replay() {
  if (!process.env.DATABASE_URL)
    throw new Error("Set DATABASE_URL in .env or the environment.");
  const original = new URL(process.env.DATABASE_URL);
  const admin = new Client({ connectionString: original.toString() });
  await admin.connect();
  // The DB name is generated locally. A replay always owns a fresh database.
  const database = "vivi_cost_" + randomUUID().replaceAll("-", "");
  try {
    await admin.query(`CREATE DATABASE "${database}"`);
    const scratch = new URL(original);
    scratch.pathname = "/" + database;
    process.env.DATABASE_URL = scratch.toString();
    try {
      execFileSync("npm", ["run", "db:migrate"], { stdio: "inherit" });
      execFileSync("npm", ["run", "db:seed", "--", "--raw-only"], {
        stdio: "inherit",
      });
      const { pool } = await import("../src/db/client");
      try {
        const { listTopics, executeAnalysis } = await import(
          "../src/domain/service"
        );
        const scopes: (Scope & { topic_id: string })[] = [];
        for (const channel of [undefined, "Perplexity", "Gemini", "ChatGPT"]) {
          const scope = {
            channel,
            current_round: "SNAP-2",
            baseline_round: "SNAP-1",
          };
          for (const topic of await listTopics(scope)) {
            if (
              topic.pairs > 0 &&
              ((topic.delta_pp ?? 0) < 0 ||
                topic.current.mentioned < topic.current.eligible * 0.5)
            )
              scopes.push({ ...scope, topic_id: topic.topic_id });
          }
        }
        assert.ok(
          scopes.length > MONTHLY_SET_LIMIT,
          "Need distinct evidence scopes for the budget boundary",
        );
        const decisions = { generated: 0, reused: 0, waiting: 0 };
        const cache = new Map<number, string>();
        const requests = pricing.monthly_requests_per_customer;
        for (let i = 0; i < requests; i++) {
          const index = i % 40;
          const { decision, analysis_id } = await executeAnalysis(
            scopes[index],
          );
          decisions[decision]++;
          if (!analysis_id)
            throw new Error("Unexpected wait inside the planned budget");
          if (cache.has(index))
            assert.equal(
              analysis_id,
              cache.get(index),
              "Wrong analysis reused",
            );
          else cache.set(index, analysis_id);
        }
        assert.deepEqual(decisions, { generated: 40, reused: 960, waiting: 0 });
        const { rows: recommendations } = await pool.query(
          `
          SELECT r.evidence_refs, before.source_snapshot_id AS before_round, after.source_snapshot_id AS after_round,
            before.question_id AS before_question, after.question_id AS after_question,
            before.channel AS before_channel, after.channel AS after_channel
          FROM recommended_actions r JOIN insights i USING(insight_id)
          JOIN observations before ON before.observation_id = r.evidence_refs->'baseline'->>'observation_id'
          JOIN observations after ON after.observation_id = r.evidence_refs->'current'->>'observation_id'
          WHERE i.analysis_id = ANY($1::uuid[])`,
          [[...cache.values()]],
        );
        assert.equal(recommendations.length, decisions.generated * 3);
        for (const record of recommendations) {
          assert.equal(record.before_round, "SNAP-1");
          assert.equal(record.after_round, "SNAP-2");
          assert.equal(
            record.before_question,
            record.evidence_refs.question_id,
          );
          assert.equal(record.after_question, record.evidence_refs.question_id);
          assert.equal(record.before_channel, record.evidence_refs.channel);
          assert.equal(record.after_channel, record.evidence_refs.channel);
        }
        const costs = monthlyCosts(
          requests,
          decisions.generated,
          recommendations.length,
        );
        assert.equal(costs.optimized_usd, 18.915);
        assert.equal(costs.baseline_usd, 40.5);
        const overflow = { generated: 0, reused: 0, waiting: 0 };
        for (const scope of scopes.slice(40, MONTHLY_SET_LIMIT + 1)) {
          const extra = await executeAnalysis(scope);
          overflow[extra.decision]++;
        }
        const warm = await executeAnalysis(scopes[0]);
        overflow[warm.decision]++;
        assert.deepEqual(overflow, { generated: 8, reused: 1, waiting: 1 });
        console.log(
          JSON.stringify(
            {
              requests,
              ...decisions,
              matched_recommendations: recommendations.length,
              ...costs,
              calls: {
                "AI-S": weeklyCollections,
                "AI-M": recommendations.length,
                "AI-L": decisions.generated,
                API001: decisions.generated,
                COL001: weeklyCollections,
              },
              additional_requests_at_limit: overflow,
              at_limit: monthlyCosts(
                requests,
                MONTHLY_SET_LIMIT,
                3 * MONTHLY_SET_LIMIT,
              ),
              same_evidence_2000_requests: monthlyCosts(2000, 40, 120),
              assumed_weekly_detection_delay_days:
                pricing.collection.reference_frequencies.find(
                  (row) => row.frequency === "weekly",
                )?.avg_detection_delay_days,
              assumed_tier_quality: pricing.model_tier_quality.tasks,
            },
            null,
            2,
          ),
        );
      } finally {
        await pool.end();
      }
    } finally {
      await admin.query(`DROP DATABASE "${database}"`);
    }
  } finally {
    await admin.end();
  }
}
replay().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
