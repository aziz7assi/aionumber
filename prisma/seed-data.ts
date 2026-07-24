/**
 * Pure, DB-free fake-data generation for the AIO-NUM seed.
 *
 * Everything here only touches `faker` (never `Math.random`), so calling
 * `faker.seed(SEED_FAKER_SEED)` before using these functions makes the
 * generated dataset fully reproducible: the same names, phones, AIO-NUM
 * numbers, visibility choices, etc. come out every time, in every
 * environment. `prisma/seed.ts` (real DB insert) and
 * `scripts/generate-seed-preview.ts` (DB-free preview/report) both import
 * from this file and call the same functions in the same order, so the
 * preview report is guaranteed to match what actually lands in the
 * database once `npx prisma db seed` runs against a real MySQL instance.
 */
import { faker } from '@faker-js/faker';
import { CampaignStatus, ContactType, Visibility } from '@prisma/client';

export const SEED_FAKER_SEED = 20260724;
export const FAKE_USER_PASSWORD = 'Passw0rd!123';

export const REGIONS = [
  'الرياض',
  'جدة',
  'الدمام',
  'مكة المكرمة',
  'المدينة المنورة',
  'الخبر',
];

export const WORK_FIELDS = [
  'تجارة',
  'طب',
  'تقنية',
  'تعليم',
  'فن',
  'هندسة',
  'قانون',
  'تسويق',
  'ضيافة وسياحة',
  'إعلام',
];

const CONTACT_TYPES: ContactType[] = [
  ContactType.PHONE,
  ContactType.EMAIL,
  ContactType.SOCIAL_INSTAGRAM,
  ContactType.SOCIAL_TWITTER,
  ContactType.SOCIAL_LINKEDIN,
];

const CONTACT_LABELS: Record<ContactType, string[]> = {
  [ContactType.PHONE]: ['هاتف شخصي', 'هاتف العمل'],
  [ContactType.EMAIL]: ['البريد الشخصي', 'بريد العمل'],
  [ContactType.SOCIAL_INSTAGRAM]: ['انستغرام'],
  [ContactType.SOCIAL_TWITTER]: ['اكس (تويتر)'],
  [ContactType.SOCIAL_LINKEDIN]: ['لينكدإن'],
  [ContactType.SOCIAL_TIKTOK]: ['تيك توك'],
  [ContactType.OTHER]: ['أخرى'],
};

const VISIBILITY_OPTIONS: Visibility[] = [
  Visibility.PUBLIC,
  Visibility.LINK_ONLY,
  Visibility.PRIVATE,
];

export interface NumberPoolPlanEntry {
  number: string;
  price: number | null;
}

export interface NumberPoolPlan {
  standard: string[];
  premium: NumberPoolPlanEntry[];
  gold: NumberPoolPlanEntry[];
}

export interface FakeContactEntryPlan {
  type: ContactType;
  value: string;
  label: string;
  visibility: Visibility;
}

export interface FakeUserPlan {
  phone: string;
  password: string;
  phoneVerified: boolean;
  aioNumber: string;
  displayName: string;
  bio: string;
  address: string;
  workField: string;
  region: string;
  walletVisibility: Visibility;
  contactEntries: FakeContactEntryPlan[];
  marketingConsent: {
    optedIn: boolean;
    region: string;
    consentedAt: Date | null;
  };
}

export interface SearchLogPlan {
  searchedNumber: string;
  resultFound: boolean;
  searcherIp: string;
  createdAt: Date;
}

export interface CampaignPlan {
  title: string;
  message: string;
  targetRegion: string | null;
  status: CampaignStatus;
  sentAt: Date | null;
}

/** Six-digit strings that "look" premium: repeated digits, sequences, round/near-round numbers. */
function buildFancyNumberPool(): string[] {
  const pool = new Set<string>();

  for (let d = 0; d <= 9; d++) {
    pool.add(String(d).repeat(6));
  }

  [
    '012345',
    '123456',
    '234567',
    '345678',
    '456789',
    '987654',
    '876543',
    '765432',
    '654321',
    '543210',
  ].forEach((n) => pool.add(n));

  for (let i = 1; i <= 9; i++) {
    pool.add(String(i * 100000).padStart(6, '0'));
  }

  for (let i = 0; i < 20; i++) {
    pool.add(`999${String(i).padStart(3, '0')}`);
  }

  while (pool.size < 69) {
    const a = faker.number.int({ min: 0, max: 9 });
    const b = faker.number.int({ min: 0, max: 9 });
    const c = faker.number.int({ min: 0, max: 9 });
    pool.add(`${a}${a}${b}${b}${c}${c}`);
  }

  return faker.helpers.shuffle(Array.from(pool));
}

function generateUniqueNumbers(count: number, used: Set<string>): string[] {
  const result: string[] = [];
  while (result.length < count) {
    const candidate = faker.string.numeric(6);
    if (!used.has(candidate)) {
      used.add(candidate);
      result.push(candidate);
    }
  }
  return result;
}

export function generateNumberPoolPlan(): NumberPoolPlan {
  const used = new Set<string>();
  const fancy = buildFancyNumberPool();

  const gold = fancy.slice(0, 15);
  const premiumFancy = fancy.slice(15, 15 + 35);
  gold.forEach((n) => used.add(n));
  premiumFancy.forEach((n) => used.add(n));

  const premiumNumbers =
    premiumFancy.length >= 35
      ? premiumFancy
      : [
          ...premiumFancy,
          ...generateUniqueNumbers(35 - premiumFancy.length, used),
        ];

  const standard = generateUniqueNumbers(150, used);

  return {
    standard,
    premium: premiumNumbers.map((number) => ({
      number,
      price: faker.number.float({ min: 20, max: 100, fractionDigits: 2 }),
    })),
    gold: gold.map((number) => ({
      number,
      price: faker.number.float({ min: 150, max: 500, fractionDigits: 2 }),
    })),
  };
}

function weightedWalletVisibility(): Visibility {
  const roll = faker.number.float({ min: 0, max: 1 });
  if (roll < 0.6) return Visibility.PUBLIC;
  if (roll < 0.85) return Visibility.LINK_ONLY;
  return Visibility.PRIVATE;
}

function buildContactEntries(
  firstName: string,
  lastName: string,
): FakeContactEntryPlan[] {
  const types = faker.helpers.arrayElements(CONTACT_TYPES, {
    min: 2,
    max: 5,
  });

  return types.map((type) => {
    const visibility = faker.helpers.arrayElement(VISIBILITY_OPTIONS);
    const label = faker.helpers.arrayElement(CONTACT_LABELS[type]);

    let value: string;
    switch (type) {
      case ContactType.PHONE:
        value = `+9665${faker.string.numeric(8)}`;
        break;
      case ContactType.EMAIL:
        value = faker.internet.email({ firstName, lastName }).toLowerCase();
        break;
      default:
        value = `@${faker.internet.username({ firstName, lastName }).toLowerCase()}`;
    }

    return { type, value, label, visibility };
  });
}

export function generateFakeUser(
  aioNumber: string,
  usedPhones: Set<string>,
): FakeUserPlan {
  const firstName = faker.person.firstName();
  const lastName = faker.person.lastName();

  let phone = `+9665${faker.string.numeric(8)}`;
  while (usedPhones.has(phone)) {
    phone = `+9665${faker.string.numeric(8)}`;
  }
  usedPhones.add(phone);

  const region = faker.helpers.arrayElement(REGIONS);
  const optedIn = faker.datatype.boolean();

  return {
    phone,
    password: FAKE_USER_PASSWORD,
    phoneVerified: faker.datatype.boolean(),
    aioNumber,
    displayName: `${firstName} ${lastName}`,
    bio: faker.person.bio(),
    address: `${faker.location.streetAddress()}, ${region}`,
    workField: faker.helpers.arrayElement(WORK_FIELDS),
    region,
    walletVisibility: weightedWalletVisibility(),
    contactEntries: buildContactEntries(firstName, lastName),
    marketingConsent: {
      optedIn,
      region,
      consentedAt: optedIn
        ? faker.date.past({ years: 1, refDate: new Date() })
        : null,
    },
  };
}

export function generateSearchLogPlan(
  soldNumbers: { number: string; publiclyVisible: boolean }[],
  count = 100,
): SearchLogPlan[] {
  const logs: SearchLogPlan[] = [];
  const existingShare = Math.round(count * 0.7);

  for (let i = 0; i < count; i++) {
    const useExisting = i < existingShare && soldNumbers.length > 0;
    const entry = useExisting
      ? faker.helpers.arrayElement(soldNumbers)
      : { number: faker.string.numeric(6), publiclyVisible: false };

    logs.push({
      searchedNumber: entry.number,
      resultFound: entry.publiclyVisible,
      searcherIp: faker.internet.ip(),
      createdAt: faker.date.recent({ days: 30 }),
    });
  }

  return logs;
}

export function generateCampaignPlan(): CampaignPlan[] {
  return [
    {
      title: 'حملة رمضان الترويجية',
      message: 'احصل على خصم خاص على الأرقام المميزة خلال شهر رمضان.',
      targetRegion: null,
      status: CampaignStatus.SENT,
      sentAt: faker.date.past({ years: 1, refDate: new Date() }),
    },
    {
      title: 'عرض الأرقام الذهبية - الرياض',
      message: 'أرقام ذهبية جديدة متاحة الآن بأسعار خاصة لسكان الرياض.',
      targetRegion: 'الرياض',
      status: CampaignStatus.DRAFT,
      sentAt: null,
    },
    {
      title: 'إطلاق ميزة الملف العام الجديد',
      message: 'جرّب الآن شكل الملف العام الجديد لمحفظتك على AIO-NUM.',
      targetRegion: null,
      status: CampaignStatus.SENT,
      sentAt: faker.date.recent({ days: 20 }),
    },
  ];
}
