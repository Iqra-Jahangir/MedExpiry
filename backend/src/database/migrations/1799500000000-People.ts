import { MigrationInterface, QueryRunner } from 'typeorm';

export class People1799500000000 implements MigrationInterface {
  name = 'People1799500000000';

  public async up(q: QueryRunner): Promise<void> {
        await q.query(`CREATE TABLE "people" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "name" character varying(60) NOT NULL, "birthYear" integer NOT NULL, "allergies" text array NOT NULL DEFAULT '{}', "householdId" uuid NOT NULL, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_aa866e71353ee94c6cc51059c5b" PRIMARY KEY ("id"))`);
        await q.query(`CREATE INDEX "IDX_d30ef3e16995cf977cb4680efc" ON "people" ("householdId") `);
        await q.query(`ALTER TABLE "medicines" ADD "forPersonId" uuid`);
        await q.query(`CREATE INDEX "IDX_c7cb6b5600a5f3572c6b8a5076" ON "medicines" ("forPersonId") `);
        await q.query(`ALTER TABLE "people" ADD CONSTRAINT "FK_d30ef3e16995cf977cb4680efc9" FOREIGN KEY ("householdId") REFERENCES "households"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await q.query(`ALTER TABLE "medicines" ADD CONSTRAINT "FK_c7cb6b5600a5f3572c6b8a50766" FOREIGN KEY ("forPersonId") REFERENCES "people"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
  }

  public async down(q: QueryRunner): Promise<void> {
        await q.query(`ALTER TABLE "medicines" DROP CONSTRAINT "FK_c7cb6b5600a5f3572c6b8a50766"`);
        await q.query(`ALTER TABLE "people" DROP CONSTRAINT "FK_d30ef3e16995cf977cb4680efc9"`);
        await q.query(`DROP INDEX "public"."IDX_c7cb6b5600a5f3572c6b8a5076"`);
        await q.query(`ALTER TABLE "medicines" DROP COLUMN "forPersonId"`);
        await q.query(`DROP INDEX "public"."IDX_d30ef3e16995cf977cb4680efc"`);
        await q.query(`DROP TABLE "people"`);
  }
}
