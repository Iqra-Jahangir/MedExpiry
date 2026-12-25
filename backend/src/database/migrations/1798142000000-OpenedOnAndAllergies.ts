import { MigrationInterface, QueryRunner } from 'typeorm';

export class OpenedOnAndAllergies1798142000000 implements MigrationInterface {
  name = 'OpenedOnAndAllergies1798142000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "medicines" ADD "openedOn" date`);
    await q.query(`ALTER TABLE "medicines" ADD "useWithinDays" integer`);
    await q.query(`ALTER TABLE "medicines" ADD CONSTRAINT "CHK_medicines_use_within_days" CHECK ("useWithinDays" IS NULL OR "useWithinDays" >= 1)`);
    await q.query(`ALTER TABLE "users" ADD "allergies" text`);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "users" DROP COLUMN "allergies"`);
    await q.query(`ALTER TABLE "medicines" DROP CONSTRAINT "CHK_medicines_use_within_days"`);
    await q.query(`ALTER TABLE "medicines" DROP COLUMN "useWithinDays"`);
    await q.query(`ALTER TABLE "medicines" DROP COLUMN "openedOn"`);
  }
}
