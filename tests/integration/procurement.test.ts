import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
const db = new PGlite();
const id = (n: number) =>
  `10000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
beforeAll(async () => {
  for (const name of [
    "202611100001_foundations",
    "202611100002_catalog_import",
    "202611130001_orders",
    "202611140001_procurement_identity",
  ])
    await db.exec(
      await readFile(`prisma/migrations/${name}/migration.sql`, "utf8"),
    );
  for (let n = 1; n <= 3; n++)
    await db.query("INSERT INTO users (id,email) VALUES ($1,$2)", [
      id(n),
      `fixture${n}@example.test`,
    ]);
  for (let n = 10; n <= 11; n++)
    await db.query(
      'INSERT INTO organizations (id,"legalName") VALUES ($1,$2)',
      [id(n), `FIXTURE ${n}`],
    );
  for (const [n, org, user] of [
    [20, 10, 1],
    [21, 10, 2],
    [22, 11, 3],
  ])
    await db.query(
      'INSERT INTO organization_members (id,"organizationId","userId") VALUES ($1,$2,$3)',
      [id(n), id(org), id(user)],
    );
  await db.query(
    'INSERT INTO departments (id,"organizationId",name) VALUES ($1,$2,$3)',
    [id(30), id(11), "Fixture B"],
  );
  await db.query(
    'INSERT INTO approval_policies (id,"organizationId",name,minimum) VALUES ($1,$2,$3,0)',
    [id(40), id(10), "Fixture policy"],
  );
  await db.query(
    'INSERT INTO approval_steps (id,"policyId",position,"roleId") SELECT $1,$2,1,id FROM roles WHERE key=$3',
    [id(41), id(40), "buyer:manager"],
  );
}, 30000);
afterAll(() => db.close());
async function createRequest(n: number) {
  await db.query(
    'INSERT INTO approval_requests (id,"organizationId","requesterId","policyId",title,description,amount,"idempotencyKey") VALUES ($1,$2,$3,$4,$5,$6,100,$7)',
    [
      id(n),
      id(10),
      id(20),
      id(40),
      "Fixture demande",
      "Justification de test",
      id(n + 100),
    ],
  );
}
describe("Procurement : migration additive et intégrité PostgreSQL", () => {
  it("conserve les tables de commandes et ne donne aucun rôle plateforme aux comptes", async () => {
    expect(
      (
        await db.query<{ count: number }>(
          "SELECT count(*)::int FROM platform_user_roles",
        )
      ).rows[0].count,
    ).toBe(0);
    expect((await db.query("SELECT * FROM purchase_orders")).rows).toEqual([]);
    expect(
      (await db.query("SELECT * FROM roles WHERE key LIKE 'buyer:%'")).rows,
    ).toHaveLength(6);
  });
  it("autorise plusieurs organisations par utilisateur et refuse les doublons", async () => {
    await db.query(
      'INSERT INTO organization_members (id,"organizationId","userId") VALUES ($1,$2,$3)',
      [id(23), id(11), id(1)],
    );
    await expect(
      db.query(
        'INSERT INTO organization_members (id,"organizationId","userId") VALUES ($1,$2,$3)',
        [id(24), id(11), id(1)],
      ),
    ).rejects.toThrow();
  });
  it("interdit un département appartenant à une autre organisation", async () => {
    await expect(
      db.query(
        'UPDATE organization_members SET "departmentId"=$1 WHERE id=$2',
        [id(30), id(20)],
      ),
    ).rejects.toThrow();
    await expect(
      db.query(
        'INSERT INTO approval_policies (id,"organizationId","departmentId",name,minimum) VALUES ($1,$2,$3,$4,0)',
        [id(42), id(10), id(30), "Mauvaise portée"],
      ),
    ).rejects.toThrow();
  });
  it("refuse un plafond négatif et une exception inconnue", async () => {
    await expect(
      db.query(
        'UPDATE organization_members SET "approvalLimit"=-1 WHERE id=$1',
        [id(20)],
      ),
    ).rejects.toThrow();
    await expect(
      db.query(
        'INSERT INTO member_permissions ("memberId","permissionId",effect) SELECT $1,id,$2 FROM permissions LIMIT 1',
        [id(20), "OTHER"],
      ),
    ).rejects.toThrow();
  });
  it("refuse une politique inter-organisation et un demandeur étranger", async () => {
    await expect(
      db.query(
        'INSERT INTO approval_requests (id,"organizationId","requesterId","policyId",title,description,amount,"idempotencyKey") VALUES ($1,$2,$3,$4,$5,$6,100,$7)',
        [id(50), id(11), id(22), id(40), "Fixture", "Justification", id(150)],
      ),
    ).rejects.toThrow();
    await expect(
      db.query(
        'INSERT INTO approval_requests (id,"organizationId","requesterId","policyId",title,description,amount,"idempotencyKey") VALUES ($1,$2,$3,$4,$5,$6,100,$7)',
        [id(51), id(10), id(22), id(40), "Fixture", "Justification", id(151)],
      ),
    ).rejects.toThrow();
  });
  it("fige le dossier, conserve sa politique et exige une décision pour avancer", async () => {
    await createRequest(60);
    await expect(
      db.query(
        "UPDATE approval_requests SET amount=101,revision=revision+1 WHERE id=$1",
        [id(60)],
      ),
    ).rejects.toThrow();
    await expect(
      db.query(
        "UPDATE approval_requests SET status='APPROVED',revision=revision+1 WHERE id=$1",
        [id(60)],
      ),
    ).rejects.toThrow();
    await expect(
      db.query("UPDATE approval_policies SET minimum=1 WHERE id=$1", [id(40)]),
    ).rejects.toThrow();
    await expect(
      db.query("DELETE FROM approval_steps WHERE id=$1", [id(41)]),
    ).rejects.toThrow();
    await expect(
      db.query(
        'INSERT INTO approval_steps (id,"policyId",position,"roleId") SELECT $1,$2,2,id FROM roles WHERE key=$3',
        [id(43), id(40), "buyer:finance"],
      ),
    ).rejects.toThrow();
  });
  it("enregistre une décision atomique puis interdit réécriture et double décision", async () => {
    await db.transaction(async (tx) => {
      await tx.query(
        "UPDATE approval_requests SET status='APPROVED',revision=1 WHERE id=$1",
        [id(60)],
      );
      await tx.query(
        'INSERT INTO approval_decisions (id,"organizationId","requestId","memberId",step,decision,reason) VALUES ($1,$2,$3,$4,1,$5,$6)',
        [id(70), id(10), id(60), id(21), "APPROVED", "Accord de test"],
      );
    });
    await expect(
      db.query(
        "UPDATE approval_decisions SET reason='Réécriture' WHERE id=$1",
        [id(70)],
      ),
    ).rejects.toThrow();
    await expect(
      db.query("DELETE FROM approval_decisions WHERE id=$1", [id(70)]),
    ).rejects.toThrow();
    await expect(
      db.query(
        "UPDATE approval_requests SET status='REJECTED',revision=2 WHERE id=$1",
        [id(60)],
      ),
    ).rejects.toThrow();
    await expect(createRequest(60)).rejects.toThrow();
  });
  it("refuse une auto-approbation même lors d'une écriture SQL directe", async () => {
    await createRequest(61);
    await expect(
      db.transaction(async (tx) => {
        await tx.query(
          "UPDATE approval_requests SET status='APPROVED',revision=1 WHERE id=$1",
          [id(61)],
        );
        await tx.query(
          'INSERT INTO approval_decisions (id,"organizationId","requestId","memberId",step,decision,reason) VALUES ($1,$2,$3,$4,1,$5,$6)',
          [id(71), id(10), id(61), id(20), "APPROVED", "Auto validation"],
        );
      }),
    ).rejects.toThrow();
    expect(
      (
        await db.query<{ status: string }>(
          "SELECT status FROM approval_requests WHERE id=$1",
          [id(61)],
        )
      ).rows[0].status,
    ).toBe("IN_REVIEW");
  });
});
