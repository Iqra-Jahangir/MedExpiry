import { MigrationInterface, QueryRunner } from 'typeorm';

export class EmailReminders1797800000000 implements MigrationInterface {
  name = 'EmailReminders1797800000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "users" ADD "emailReminders" boolean NOT NULL DEFAULT true`);
    await q.query(`ALTER TABLE "notifications" ADD "emailedAt" TIMESTAMP`);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "notifications" DROP COLUMN "emailedAt"`);
    await q.query(`ALTER TABLE "users" DROP COLUMN "emailReminders"`);
  }
}
