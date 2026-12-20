import { MigrationInterface, QueryRunner } from "typeorm";

export class InitialSchema1796710313738 implements MigrationInterface {
    name = 'InitialSchema1796710313738'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "households" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "name" character varying(60) NOT NULL, "inviteCode" character varying(8) NOT NULL, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_422469a6ea94e4822ad3b8fee84" UNIQUE ("inviteCode"), CONSTRAINT "PK_2b1aef2640717132e9231aac756" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TYPE "public"."users_role_enum" AS ENUM('ADMIN', 'MEMBER')`);
        await queryRunner.query(`CREATE TABLE "users" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "name" character varying(60) NOT NULL, "email" character varying(120) NOT NULL, "passwordHash" character varying NOT NULL, "role" "public"."users_role_enum" NOT NULL DEFAULT 'MEMBER', "householdId" uuid NOT NULL, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_97672ac88f789774dd47f7c8be3" UNIQUE ("email"), CONSTRAINT "PK_a3ffb1c0c8416b9fc6f907b7433" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "categories" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "name" character varying(40) NOT NULL, "householdId" uuid NOT NULL, CONSTRAINT "UQ_c0d26c0906fc73d6fa50f0160ac" UNIQUE ("householdId", "name"), CONSTRAINT "PK_24dbc6126a28ff948da33e97d3b" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TYPE "public"."medicines_storage_enum" AS ENUM('ROOM_TEMPERATURE', 'COOL_DRY_PLACE', 'FRIDGE', 'AWAY_FROM_LIGHT')`);
        await queryRunner.query(`CREATE TABLE "medicines" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "name" character varying(100) NOT NULL, "quantity" integer NOT NULL, "unit" character varying(20) NOT NULL DEFAULT 'tablets', "lowStockThreshold" integer NOT NULL DEFAULT '5', "expiryDate" date NOT NULL, "storage" "public"."medicines_storage_enum" NOT NULL DEFAULT 'ROOM_TEMPERATURE', "forWhom" character varying(60), "notes" text, "lastRefilledAt" TIMESTAMP, "categoryId" uuid, "householdId" uuid NOT NULL, "createdById" uuid, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "CHK_d41379e7833eed9c7fad7a98b2" CHECK ("lowStockThreshold" >= 0), CONSTRAINT "CHK_0dcad0758c1a6e4d722b575001" CHECK ("quantity" >= 0), CONSTRAINT "PK_77b93851766f7ab93f71f44b18b" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_e18a2fbd4a52c03f8391bed92c" ON "medicines" ("expiryDate") `);
        await queryRunner.query(`CREATE INDEX "IDX_ac68db4f7d778f86f9b71ec14a" ON "medicines" ("householdId") `);
        await queryRunner.query(`CREATE TABLE "audit_logs" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "action" character varying(40) NOT NULL, "entityType" character varying(30) NOT NULL, "entityId" character varying, "entityLabel" character varying(120), "details" jsonb NOT NULL DEFAULT '{}', "userId" uuid, "actorName" character varying(60) NOT NULL, "householdId" uuid NOT NULL, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_1bb179d048bbc581caa3b013439" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_f23279fad63453147a8efb46cf" ON "audit_logs" ("entityId") `);
        await queryRunner.query(`CREATE INDEX "IDX_8de54221f9578cc109e08afff1" ON "audit_logs" ("householdId") `);
        await queryRunner.query(`CREATE INDEX "IDX_c69efb19bf127c97e6740ad530" ON "audit_logs" ("createdAt") `);
        await queryRunner.query(`CREATE TABLE "reminder_settings" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "householdId" uuid NOT NULL, "expiryLeadDays" integer NOT NULL DEFAULT '30', "refillAlertsOn" boolean NOT NULL DEFAULT true, CONSTRAINT "UQ_e368379cd816ac0b0b4bb797b69" UNIQUE ("householdId"), CONSTRAINT "REL_e368379cd816ac0b0b4bb797b6" UNIQUE ("householdId"), CONSTRAINT "CHK_fbd7d4cd87f4f73bea51f49912" CHECK ("expiryLeadDays" BETWEEN 1 AND 365), CONSTRAINT "PK_8967b53d42011ef8628dc889979" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TYPE "public"."notifications_type_enum" AS ENUM('EXPIRING', 'EXPIRED', 'LOW_STOCK')`);
        await queryRunner.query(`CREATE TABLE "notifications" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "userId" uuid NOT NULL, "householdId" character varying NOT NULL, "type" "public"."notifications_type_enum" NOT NULL, "message" character varying(255) NOT NULL, "medicineId" uuid, "isRead" boolean NOT NULL DEFAULT false, "dedupeKey" character varying(120) NOT NULL, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_c62de5d9997d20f505ce7798129" UNIQUE ("userId", "dedupeKey"), CONSTRAINT "PK_6a72c3c0f683f6462415e653c3a" PRIMARY KEY ("id"))`);
        await queryRunner.query(`ALTER TABLE "users" ADD CONSTRAINT "FK_079b6673b88101596abc9ef0fce" FOREIGN KEY ("householdId") REFERENCES "households"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "categories" ADD CONSTRAINT "FK_177026800d6c8e600ab486d1a7b" FOREIGN KEY ("householdId") REFERENCES "households"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "medicines" ADD CONSTRAINT "FK_d8ef649b02f4350921081e842b6" FOREIGN KEY ("categoryId") REFERENCES "categories"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "medicines" ADD CONSTRAINT "FK_ac68db4f7d778f86f9b71ec14a6" FOREIGN KEY ("householdId") REFERENCES "households"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "medicines" ADD CONSTRAINT "FK_d1eb3bb84d9632d20fc1ef5e278" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "audit_logs" ADD CONSTRAINT "FK_cfa83f61e4d27a87fcae1e025ab" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "audit_logs" ADD CONSTRAINT "FK_8de54221f9578cc109e08afff15" FOREIGN KEY ("householdId") REFERENCES "households"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "reminder_settings" ADD CONSTRAINT "FK_e368379cd816ac0b0b4bb797b69" FOREIGN KEY ("householdId") REFERENCES "households"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "notifications" ADD CONSTRAINT "FK_692a909ee0fa9383e7859f9b406" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "notifications" ADD CONSTRAINT "FK_c050bf20ad65825824176379c57" FOREIGN KEY ("medicineId") REFERENCES "medicines"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "notifications" DROP CONSTRAINT "FK_c050bf20ad65825824176379c57"`);
        await queryRunner.query(`ALTER TABLE "notifications" DROP CONSTRAINT "FK_692a909ee0fa9383e7859f9b406"`);
        await queryRunner.query(`ALTER TABLE "reminder_settings" DROP CONSTRAINT "FK_e368379cd816ac0b0b4bb797b69"`);
        await queryRunner.query(`ALTER TABLE "audit_logs" DROP CONSTRAINT "FK_8de54221f9578cc109e08afff15"`);
        await queryRunner.query(`ALTER TABLE "audit_logs" DROP CONSTRAINT "FK_cfa83f61e4d27a87fcae1e025ab"`);
        await queryRunner.query(`ALTER TABLE "medicines" DROP CONSTRAINT "FK_d1eb3bb84d9632d20fc1ef5e278"`);
        await queryRunner.query(`ALTER TABLE "medicines" DROP CONSTRAINT "FK_ac68db4f7d778f86f9b71ec14a6"`);
        await queryRunner.query(`ALTER TABLE "medicines" DROP CONSTRAINT "FK_d8ef649b02f4350921081e842b6"`);
        await queryRunner.query(`ALTER TABLE "categories" DROP CONSTRAINT "FK_177026800d6c8e600ab486d1a7b"`);
        await queryRunner.query(`ALTER TABLE "users" DROP CONSTRAINT "FK_079b6673b88101596abc9ef0fce"`);
        await queryRunner.query(`DROP TABLE "notifications"`);
        await queryRunner.query(`DROP TYPE "public"."notifications_type_enum"`);
        await queryRunner.query(`DROP TABLE "reminder_settings"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_c69efb19bf127c97e6740ad530"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_8de54221f9578cc109e08afff1"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_f23279fad63453147a8efb46cf"`);
        await queryRunner.query(`DROP TABLE "audit_logs"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_ac68db4f7d778f86f9b71ec14a"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_e18a2fbd4a52c03f8391bed92c"`);
        await queryRunner.query(`DROP TABLE "medicines"`);
        await queryRunner.query(`DROP TYPE "public"."medicines_storage_enum"`);
        await queryRunner.query(`DROP TABLE "categories"`);
        await queryRunner.query(`DROP TABLE "users"`);
        await queryRunner.query(`DROP TYPE "public"."users_role_enum"`);
        await queryRunner.query(`DROP TABLE "households"`);
    }

}
