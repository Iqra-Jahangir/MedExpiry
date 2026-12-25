import { MigrationInterface, QueryRunner } from 'typeorm';

/** Member 2: active ingredient for safety checks + dose courses for schedules/adherence. */
export class ActiveIngredientAndDoseCourses1799000000000 implements MigrationInterface {
  name = 'ActiveIngredientAndDoseCourses1799000000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "medicines" ADD "activeIngredient" character varying(100)`);
    await q.query(`CREATE TABLE "dose_courses" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "medicineId" uuid NOT NULL, "personId" uuid NOT NULL, "doseAmount" integer NOT NULL DEFAULT 1, "timesPerDay" integer NOT NULL, "startDate" date NOT NULL, "endDate" date NOT NULL, "notes" text, "householdId" uuid NOT NULL, "createdById" uuid, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "CHK_dose_courses_amount" CHECK ("doseAmount" >= 1), CONSTRAINT "CHK_dose_courses_times" CHECK ("timesPerDay" BETWEEN 1 AND 6), CONSTRAINT "CHK_dose_courses_dates" CHECK ("endDate" >= "startDate"), CONSTRAINT "PK_dose_courses" PRIMARY KEY ("id"))`);
    await q.query(`CREATE INDEX "IDX_dose_courses_medicine" ON "dose_courses" ("medicineId")`);
    await q.query(`CREATE INDEX "IDX_dose_courses_household" ON "dose_courses" ("householdId")`);
    await q.query(`ALTER TABLE "dose_courses" ADD CONSTRAINT "FK_dose_courses_medicine" FOREIGN KEY ("medicineId") REFERENCES "medicines"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    await q.query(`ALTER TABLE "dose_courses" ADD CONSTRAINT "FK_dose_courses_person" FOREIGN KEY ("personId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    await q.query(`ALTER TABLE "dose_courses" ADD CONSTRAINT "FK_dose_courses_household" FOREIGN KEY ("householdId") REFERENCES "households"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    await q.query(`ALTER TABLE "dose_courses" ADD CONSTRAINT "FK_dose_courses_created_by" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE "dose_courses"`);
    await q.query(`ALTER TABLE "medicines" DROP COLUMN "activeIngredient"`);
  }
}
