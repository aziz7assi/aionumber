import { faker } from '@faker-js/faker';
import {
  ContactType,
  NumberStatus,
  NumberTier,
  PrismaClient,
  Role,
  Visibility,
  WalletStatus,
} from '@prisma/client';
import * as bcrypt from 'bcrypt';
import {
  FAKE_USER_PASSWORD,
  SEED_FAKER_SEED,
  generateCampaignPlan,
  generateFakeUser,
  generateNumberPoolPlan,
  generateSearchLogPlan,
} from './seed-data';

const prisma = new PrismaClient();

const FAKE_USERS_COUNT = 40;
const SEARCH_LOGS_COUNT = 100;

function randomStandardNumber(): string {
  return Math.floor(Math.random() * 1_000_000)
    .toString()
    .padStart(6, '0');
}

async function ensureAdmin() {
  const phone = process.env.ADMIN_PHONE || '+966500000001';
  const password = process.env.ADMIN_PASSWORD || 'AdminPass123';

  const existing = await prisma.user.findUnique({ where: { phone } });
  if (existing) {
    console.log(`Admin user already exists: ${phone}`);
    return;
  }

  const passwordHash = await bcrypt.hash(password, 10);

  await prisma.$transaction(async (tx) => {
    const admin = await tx.user.create({
      data: { phone, passwordHash, role: Role.ADMIN, phoneVerified: true },
    });

    const aioNumber = randomStandardNumber();
    await tx.wallet.create({
      data: {
        userId: admin.id,
        aioNumber,
        displayName: 'AIO-NUM Admin',
        visibility: Visibility.PRIVATE,
        status: WalletStatus.ACTIVE,
      },
    });

    await tx.marketingConsent.create({
      data: { userId: admin.id, optedIn: false },
    });
  });

  console.log(`Seeded admin user: ${phone} / ${password}`);
}

async function seedDemoData() {
  const existingPoolCount = await prisma.numberPool.count();
  if (existingPoolCount > 0) {
    console.log(
      `NumberPool already has ${existingPoolCount} entries — skipping demo data generation (safe to re-run).`,
    );
    return;
  }

  // Deterministic: same seed => same fake names/phones/numbers every run.
  faker.seed(SEED_FAKER_SEED);

  const plan = generateNumberPoolPlan();

  await prisma.numberPool.createMany({
    data: plan.standard.map((number) => ({
      number,
      tier: NumberTier.STANDARD,
      status: NumberStatus.AVAILABLE,
    })),
  });
  await prisma.numberPool.createMany({
    data: plan.premium.map(({ number, price }) => ({
      number,
      tier: NumberTier.PREMIUM,
      status: NumberStatus.AVAILABLE,
      price,
    })),
  });
  await prisma.numberPool.createMany({
    data: plan.gold.map(({ number, price }) => ({
      number,
      tier: NumberTier.GOLD,
      status: NumberStatus.AVAILABLE,
      price,
    })),
  });
  console.log(
    `Created NumberPool: ${plan.standard.length} STANDARD, ${plan.premium.length} PREMIUM, ${plan.gold.length} GOLD (all AVAILABLE).`,
  );

  const usersPasswordHash = await bcrypt.hash(FAKE_USER_PASSWORD, 10);
  const usedPhones = new Set<string>();
  const numbersForUsers = plan.standard.slice(0, FAKE_USERS_COUNT);

  const createdUsers: {
    phone: string;
    aioNumber: string;
    walletVisibility: Visibility;
  }[] = [];

  for (const aioNumber of numbersForUsers) {
    const fakeUser = generateFakeUser(aioNumber, usedPhones);

    await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          phone: fakeUser.phone,
          passwordHash: usersPasswordHash,
          phoneVerified: fakeUser.phoneVerified,
        },
      });

      const wallet = await tx.wallet.create({
        data: {
          userId: user.id,
          aioNumber: fakeUser.aioNumber,
          displayName: fakeUser.displayName,
          bio: fakeUser.bio,
          address: fakeUser.address,
          workField: fakeUser.workField,
          visibility: fakeUser.walletVisibility,
          status: WalletStatus.ACTIVE,
        },
      });

      if (fakeUser.contactEntries.length > 0) {
        await tx.contactEntry.createMany({
          data: fakeUser.contactEntries.map((entry) => ({
            walletId: wallet.id,
            type: entry.type as ContactType,
            value: entry.value,
            label: entry.label,
            visibility: entry.visibility,
          })),
        });
      }

      await tx.marketingConsent.create({
        data: {
          userId: user.id,
          optedIn: fakeUser.marketingConsent.optedIn,
          region: fakeUser.marketingConsent.region,
          consentedAt: fakeUser.marketingConsent.consentedAt,
        },
      });

      await tx.numberPool.update({
        where: { number: fakeUser.aioNumber },
        data: {
          status: NumberStatus.SOLD,
          reservedByUserId: user.id,
          reservedAt: new Date(),
        },
      });
    });

    createdUsers.push({
      phone: fakeUser.phone,
      aioNumber: fakeUser.aioNumber,
      walletVisibility: fakeUser.walletVisibility,
    });
  }
  console.log(
    `Created ${createdUsers.length} fake users with wallets + contact entries + marketing consent.`,
  );

  const searchLogPlan = generateSearchLogPlan(
    createdUsers.map((u) => ({
      number: u.aioNumber,
      publiclyVisible: u.walletVisibility === Visibility.PUBLIC,
    })),
    SEARCH_LOGS_COUNT,
  );
  await prisma.searchLog.createMany({
    data: searchLogPlan.map((log) => ({
      searchedNumber: log.searchedNumber,
      resultFound: log.resultFound,
      searcherIp: log.searcherIp,
      createdAt: log.createdAt,
    })),
  });
  console.log(`Created ${searchLogPlan.length} SearchLog entries.`);

  const admin = await prisma.user.findFirst({ where: { role: Role.ADMIN } });
  if (admin) {
    const campaignPlan = generateCampaignPlan();
    for (const campaign of campaignPlan) {
      await prisma.campaign.create({
        data: {
          title: campaign.title,
          message: campaign.message,
          targetRegion: campaign.targetRegion,
          status: campaign.status,
          sentAt: campaign.sentAt,
          createdByAdminId: admin.id,
        },
      });
    }
    console.log(`Created ${campaignPlan.length} Campaign entries.`);
  }
}

async function printSummary() {
  const [
    users,
    wallets,
    contactEntries,
    numbers,
    searchLogs,
    marketingConsents,
    campaigns,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.wallet.count(),
    prisma.contactEntry.count(),
    prisma.numberPool.count(),
    prisma.searchLog.count(),
    prisma.marketingConsent.count(),
    prisma.campaign.count(),
  ]);

  console.log('\n--- Seed summary (final row counts) ---');
  console.log(`User:             ${users}`);
  console.log(`Wallet:           ${wallets}`);
  console.log(`ContactEntry:     ${contactEntries}`);
  console.log(`NumberPool:       ${numbers}`);
  console.log(`SearchLog:        ${searchLogs}`);
  console.log(`MarketingConsent: ${marketingConsents}`);
  console.log(`Campaign:         ${campaigns}`);
}

async function main() {
  await ensureAdmin();
  await seedDemoData();
  await printSummary();
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
