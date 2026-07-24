/**
 * DB-free preview of the AIO-NUM seed dataset.
 *
 * Calls the exact same pure generators as prisma/seed.ts, in the exact
 * same order, with the exact same faker seed — so this produces the
 * identical dataset (names, phones, AIO-NUM numbers, visibility, etc.)
 * that `npx prisma db seed` will insert into a real MySQL database.
 * Useful to inspect/document the seed contents without a database
 * connection. Writes docs/SEED-DATA.md.
 */
import * as fs from 'fs';
import * as path from 'path';
import { faker } from '@faker-js/faker';
import { Visibility } from '@prisma/client';
import {
  FAKE_USER_PASSWORD,
  SEED_FAKER_SEED,
  generateCampaignPlan,
  generateFakeUser,
  generateNumberPoolPlan,
  generateSearchLogPlan,
  type FakeUserPlan,
} from '../prisma/seed-data';

const FAKE_USERS_COUNT = 40;
const SEARCH_LOGS_COUNT = 100;

function main() {
  faker.seed(SEED_FAKER_SEED);

  const plan = generateNumberPoolPlan();
  const numbersForUsers = plan.standard.slice(0, FAKE_USERS_COUNT);
  const remainingStandard = plan.standard.slice(FAKE_USERS_COUNT);
  const usedPhones = new Set<string>();

  const users: FakeUserPlan[] = numbersForUsers.map((aioNumber) =>
    generateFakeUser(aioNumber, usedPhones),
  );

  const searchLogPlan = generateSearchLogPlan(
    users.map((u) => ({
      number: u.aioNumber,
      publiclyVisible: u.walletVisibility === Visibility.PUBLIC,
    })),
    SEARCH_LOGS_COUNT,
  );

  const campaignPlan = generateCampaignPlan();

  const visibilityCounts = users.reduce(
    (acc, u) => {
      acc[u.walletVisibility] = (acc[u.walletVisibility] || 0) + 1;
      return acc;
    },
    {} as Record<string, number>,
  );

  const contactEntries = users.flatMap((u) => u.contactEntries);
  const contactTypeCounts = contactEntries.reduce(
    (acc, e) => {
      acc[e.type] = (acc[e.type] || 0) + 1;
      return acc;
    },
    {} as Record<string, number>,
  );
  const contactVisibilityCounts = contactEntries.reduce(
    (acc, e) => {
      acc[e.visibility] = (acc[e.visibility] || 0) + 1;
      return acc;
    },
    {} as Record<string, number>,
  );

  const optedInCount = users.filter((u) => u.marketingConsent.optedIn).length;
  const regionCounts = users.reduce(
    (acc, u) => {
      acc[u.region] = (acc[u.region] || 0) + 1;
      return acc;
    },
    {} as Record<string, number>,
  );

  const foundLogsCount = searchLogPlan.filter((l) => l.resultFound).length;

  const adminPhone = process.env.ADMIN_PHONE || '+966500000001';
  const adminPassword = process.env.ADMIN_PASSWORD || 'AdminPass123';

  const lines: string[] = [];
  lines.push('# بيانات Seed التجريبية - AIO-NUM');
  lines.push('');
  lines.push(
    '> ⚠️ كل البيانات هنا وهمية بالكامل (مولّدة عبر `@faker-js/faker`) ولا تعود لأي شخص حقيقي. ' +
      'الملف يعكس بالضبط ما ينتج عن تشغيل `npx prisma db seed` (المولّد نفسه، بنفس الـ seed الثابت ' +
      `\`${SEED_FAKER_SEED}\`, لذلك القيم أدناه حتمية ومطابقة لما سيُدرج فعلياً في قاعدة البيانات).`,
  );
  lines.push('');

  lines.push('## حساب الأدمن');
  lines.push('');
  lines.push('| الحقل | القيمة |');
  lines.push('|---|---|');
  lines.push(`| الهاتف | \`${adminPhone}\` |`);
  lines.push(`| كلمة المرور | \`${adminPassword}\` |`);
  lines.push(
    '| ملاحظة | مأخوذة من متغيرات البيئة `ADMIN_PHONE` / `ADMIN_PASSWORD`، والقيم أعلاه هي القيم الافتراضية إن لم تُضبط. |',
  );
  lines.push('');

  lines.push('## NumberPool (200 رقم إجمالاً)');
  lines.push('');
  lines.push('| Tier | العدد الابتدائي | نطاق السعر | الحالة بعد التسجيل |');
  lines.push('|---|---|---|---|');
  lines.push(
    `| STANDARD | ${plan.standard.length} | بدون سعر | ${FAKE_USERS_COUNT} تتحول SOLD (تُسحب تلقائياً لأول ${FAKE_USERS_COUNT} مستخدم)، الباقي (${remainingStandard.length}) يبقى AVAILABLE |`,
  );
  lines.push(
    `| PREMIUM | ${plan.premium.length} | 20 - 100 | يبقى AVAILABLE (لم يُشترَ أي رقم مميز بالسيد) |`,
  );
  lines.push(
    `| GOLD | ${plan.gold.length} | 150 - 500 | يبقى AVAILABLE (لم يُشترَ أي رقم ذهبي بالسيد) |`,
  );
  lines.push('');
  lines.push(
    `أمثلة على أرقام GOLD المولّدة: ${plan.gold
      .slice(0, 8)
      .map((n) => `\`${n.number}\``)
      .join('، ')} ...`,
  );
  lines.push('');
  lines.push(
    `أمثلة على أرقام PREMIUM المولّدة: ${plan.premium
      .slice(0, 8)
      .map((n) => `\`${n.number}\` ($${n.price})`)
      .join('، ')} ...`,
  );
  lines.push('');

  lines.push('## المستخدمون الوهميون (40 مستخدم)');
  lines.push('');
  lines.push(
    `كلمة مرور موحّدة لكل المستخدمين الوهميين (لتسهيل تسجيل الدخول أثناء الاختبار): \`${FAKE_USER_PASSWORD}\``,
  );
  lines.push('');
  lines.push(
    `توزيع visibility للمحفظة: PUBLIC=${visibilityCounts[Visibility.PUBLIC] || 0} (${(((visibilityCounts[Visibility.PUBLIC] || 0) / FAKE_USERS_COUNT) * 100).toFixed(0)}%)، ` +
      `LINK_ONLY=${visibilityCounts[Visibility.LINK_ONLY] || 0} (${(((visibilityCounts[Visibility.LINK_ONLY] || 0) / FAKE_USERS_COUNT) * 100).toFixed(0)}%)، ` +
      `PRIVATE=${visibilityCounts[Visibility.PRIVATE] || 0} (${(((visibilityCounts[Visibility.PRIVATE] || 0) / FAKE_USERS_COUNT) * 100).toFixed(0)}%)`,
  );
  lines.push('');
  lines.push(
    '| # | الهاتف | AIO-NUM | الاسم | مجال العمل | المنطقة | ظهور المحفظة | عدد جهات الاتصال | موافقة تسويقية |',
  );
  lines.push('|---|---|---|---|---|---|---|---|---|');
  users.forEach((u, i) => {
    lines.push(
      `| ${i + 1} | ${u.phone} | ${u.aioNumber} | ${u.displayName} | ${u.workField} | ${u.region} | ${u.walletVisibility} | ${u.contactEntries.length} | ${u.marketingConsent.optedIn ? 'نعم' : 'لا'} |`,
    );
  });
  lines.push('');

  lines.push('## ContactEntry');
  lines.push('');
  lines.push(`إجمالي السجلات: ${contactEntries.length}`);
  lines.push('');
  lines.push('| النوع | العدد |');
  lines.push('|---|---|');
  Object.entries(contactTypeCounts).forEach(([type, count]) => {
    lines.push(`| ${type} | ${count} |`);
  });
  lines.push('');
  lines.push('| مستوى الظهور | العدد |');
  lines.push('|---|---|');
  Object.entries(contactVisibilityCounts).forEach(([vis, count]) => {
    lines.push(`| ${vis} | ${count} |`);
  });
  lines.push('');

  lines.push('## MarketingConsent');
  lines.push('');
  lines.push(
    `الموافقون (optedIn=true): ${optedInCount} / ${FAKE_USERS_COUNT} (بالإضافة إلى سجل الأدمن optedIn=false، الإجمالي ${FAKE_USERS_COUNT + 1} سجل)`,
  );
  lines.push('');
  lines.push('| المنطقة | عدد المستخدمين |');
  lines.push('|---|---|');
  Object.entries(regionCounts).forEach(([region, count]) => {
    lines.push(`| ${region} | ${count} |`);
  });
  lines.push('');

  lines.push('## SearchLog');
  lines.push('');
  lines.push(
    `${searchLogPlan.length} سجل، منها ${foundLogsCount} بنتيجة resultFound=true و ${searchLogPlan.length - foundLogsCount} بنتيجة resultFound=false، موزعة على آخر 30 يوماً.`,
  );
  lines.push('');

  lines.push('## Campaign');
  lines.push('');
  lines.push('| العنوان | الحالة | المنطقة المستهدفة |');
  lines.push('|---|---|---|');
  campaignPlan.forEach((c) => {
    lines.push(`| ${c.title} | ${c.status} | ${c.targetRegion || 'الكل'} |`);
  });
  lines.push('');

  lines.push('## إجمالي عدد السجلات المتوقّع بعد تشغيل السيد الحقيقي');
  lines.push('');
  lines.push('| الجدول | العدد |');
  lines.push('|---|---|');
  lines.push(`| User | ${FAKE_USERS_COUNT + 1} (40 وهمي + 1 أدمن) |`);
  lines.push(`| Wallet | ${FAKE_USERS_COUNT + 1} |`);
  lines.push(`| ContactEntry | ${contactEntries.length} |`);
  lines.push(`| NumberPool | 200 |`);
  lines.push(`| SearchLog | ${searchLogPlan.length} |`);
  lines.push(`| MarketingConsent | ${FAKE_USERS_COUNT + 1} |`);
  lines.push(`| Campaign | ${campaignPlan.length} |`);
  lines.push('');
  lines.push(
    '> لتشغيل السيد فعلياً على قاعدة بيانات MySQL حقيقية: `docker-compose up -d mysql redis` ثم ' +
      '`npx prisma migrate dev --name init` ثم `npx prisma db seed`.',
  );

  const outPath = path.join(__dirname, '..', 'docs', 'SEED-DATA.md');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, lines.join('\n'));

  console.log(`Wrote ${outPath}`);
  console.log('--- quick counts ---');
  console.log({
    users: FAKE_USERS_COUNT + 1,
    contactEntries: contactEntries.length,
    numberPool: 200,
    searchLogs: searchLogPlan.length,
    marketingConsents: FAKE_USERS_COUNT + 1,
    campaigns: campaignPlan.length,
  });
}

main();
