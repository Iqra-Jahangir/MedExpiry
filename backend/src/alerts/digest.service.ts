import { BadGatewayException, HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, MoreThanOrEqual, Repository } from 'typeorm';
import { AuthUser } from '../common/decorators';
import { buildDigest, DigestLine } from '../mail/digest.template';
import { MailService } from '../mail/mail.service';
import { User } from '../users/user.entity';
import { Notification } from './notification.entity';

const MAX_AGE_DAYS = 7; // never email stale backlog (e.g. right after turning email on)
const MAX_TESTS_PER_HOUR = 5;
/** `.test` is a reserved TLD (RFC 2606): the seeded demo accounts can never receive mail, so do not try. */
const deliverable = (email: string) => !/\.test$/i.test(email);

@Injectable()
export class DigestService {
  private log = new Logger('Digest');
  private tests = new Map<string, number[]>();

  constructor(
    @InjectRepository(User) private users: Repository<User>,
    @InjectRepository(Notification) private notes: Repository<Notification>,
    private mail: MailService,
    private cfg: ConfigService,
  ) {}

  private appUrl() { return this.cfg.get<string>('APP_URL', 'http://localhost:5173'); }
  private cutoff() { return new Date(Date.now() - MAX_AGE_DAYS * 86400000); }
  private lines(rows: Notification[]): DigestLine[] { return rows.map((n) => ({ type: n.type as DigestLine['type'], message: n.message })); }

  /**
   * Daily job: every member who has reminders on gets ONE email with their unread, not-yet-emailed alerts.
   * Each alert is emailed at most once (emailedAt), a failed send is retried next run, and one bad address never stops the rest.
   */
  async sendForHousehold(householdId: string): Promise<number> {
    if (!this.mail.isConfigured()) return 0;
    const members = await this.users.find({ where: { householdId, emailReminders: true } });
    let sent = 0;
    for (const u of members) {
      if (!deliverable(u.email)) continue;
      try {
        const pending = await this.notes.find({
          where: { userId: u.id, emailedAt: IsNull(), isRead: false, createdAt: MoreThanOrEqual(this.cutoff()) },
          order: { createdAt: 'ASC' },
        });
        if (!pending.length) continue;
        await this.mail.send({ to: u.email, ...buildDigest({ name: u.name, lines: this.lines(pending), appUrl: this.appUrl() }) });
        await this.notes.update({ id: In(pending.map((n) => n.id)) }, { emailedAt: new Date() });
        sent++;
      } catch (e) {
        this.log.warn(`Reminder email for user ${u.id} failed, will retry on the next run: ${(e as Error).message.slice(0, 200)}`);
      }
    }
    return sent;
  }

  /** "Send me a test email": proves SMTP works and shows the person what they will receive. Does not mark anything as emailed. */
  async sendTest(user: AuthUser) {
    const now = Date.now();
    const recent = (this.tests.get(user.id) ?? []).filter((t) => now - t < 3600_000);
    if (recent.length >= MAX_TESTS_PER_HOUR) throw new HttpException('Too many test emails this hour. Please try again later.', HttpStatus.TOO_MANY_REQUESTS);
    recent.push(now); this.tests.set(user.id, recent);

    const rows = await this.notes.find({ where: { userId: user.id, isRead: false, createdAt: MoreThanOrEqual(this.cutoff()) }, order: { createdAt: 'ASC' } });
    try {
      const res = await this.mail.send({ to: user.email, ...buildDigest({ name: user.name, lines: this.lines(rows), appUrl: this.appUrl() }) });
      return { ...res, to: user.email, items: rows.length };
    } catch (e) {
      this.log.warn(`Test email failed: ${(e as Error).message}`);
      throw new BadGatewayException(`The email could not be sent (${(e as Error).message.slice(0, 120)}). Check the SMTP settings on the server.`);
    }
  }
}
