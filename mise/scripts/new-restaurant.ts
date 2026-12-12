import { writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname } from 'node:path';
import { saveDataset, datasetPath, type Dataset } from '../src/store/index.js';
import { UNREVIEWED } from '../src/domain/allergens.js';
import { bold, dim, green, yellow, red, heading, parseArgs } from '../src/lib/cli.js';

/**
 * Start a real restaurant.
 *
 * Onboarding is where this kind of product dies. The demo restaurant is built
 * by a seed script full of TypeScript; a paying customer cannot be, so this
 * writes an empty dataset plus a worksheet they fill in with the two things
 * only they know: their ingredients and their recipes. Invoices arrive through
 * `npm run ingest`; sales and stocktakes are added later.
 *
 *   npx tsx scripts/new-restaurant.ts --name "Bistro Example" --vat 0.19
 *
 * Nothing here invents data. Every field starts empty or absent, including
 * every allergen profile, which starts UNREVIEWED -- so a brand new restaurant
 * can declare nothing until somebody reviews something. That is the correct
 * starting state and it is the one customers find surprising, so the script
 * says so out loud.
 */

const TEMPLATE = `# Mise worksheet
#
# Fill this in and run:  npx tsx scripts/import.ts worksheet.txt
#
# Two sections. Blank lines and lines starting with # are ignored.
# Separator is a pipe: |
#
# INGREDIENTS
#   name | unit | category | yield% | g per piece
#
#   unit      g, ml or ea -- the unit your RECIPES use, not the pack
#   category  meat, fish, dairy, produce, dry, oils, drinks
#   yield%    usable fraction after trim, blank if never weighed
#             (blank is honest; the costing will say it assumed 100%)
#   g/piece   only for things counted: one egg, one bunch
#
# RECIPES
#   dish or prep | name | menu price incl. VAT | batch yield
#     component | quantity | unit
#
#   An indented line is a component of the recipe above it.
#   A component may be another recipe: write its name.
#   Quantity is AS PLATED, before any trim loss.

INGREDIENTS
Chicken thigh, bone-in | g | meat   | 68 |
Butter                 | g | dairy  |    |
Eggs, size M           | ea| dairy  |    | 58
Flat-leaf parsley      | g | produce| 56 | 30

RECIPES
prep | Garlic butter | | 500 g
  Butter            | 500 | g
  Flat-leaf parsley | 15  | g

dish | Chicken with garlic butter | 12.90 | 1 ea
  Chicken thigh, bone-in | 200 | g
  Garlic butter          | 20  | g
`;

async function main(): Promise<void> {
  const { flags } = parseArgs(process.argv.slice(2));
  const name = typeof flags['name'] === 'string' ? flags['name'] : '';
  if (!name) {
    console.error(red('Give the restaurant a name: --name "Bistro Example"'));
    process.exit(1);
  }

  const vat = Number.parseFloat(String(flags['vat'] ?? '0.19'));
  const target = Number.parseFloat(String(flags['target'] ?? '0.30'));
  if (!Number.isFinite(vat) || vat < 0 || vat > 1) {
    console.error(red('--vat is a fraction: 0.19 for 19%.'));
    process.exit(1);
  }
  if (!Number.isFinite(target) || target <= 0 || target >= 1) {
    console.error(red('--target is a fraction of net revenue: 0.30 for 30%.'));
    process.exit(1);
  }

  const path = datasetPath();
  if (existsSync(path) && flags['force'] !== true) {
    console.error(red(`${path} already exists. Move it aside, or pass --force.`));
    process.exit(1);
  }

  const data: Dataset = {
    restaurant: {
      id: name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'restaurant',
      name,
      country: typeof flags['country'] === 'string' ? flags['country'] : 'SK',
      currency: 'EUR',
      defaultVatRate: vat,
      targetFoodCostRatio: target,
    },
    suppliers: [], products: [], ingredients: [], invoices: [],
    recipes: [], sales: [], stockCounts: [],
  };
  await saveDataset(data, path);

  const worksheet = 'worksheet.txt';
  if (!existsSync(worksheet)) {
    await mkdir(dirname(worksheet) === '.' ? '.' : dirname(worksheet), { recursive: true });
    await writeFile(worksheet, TEMPLATE, 'utf8');
  }

  console.log(heading(`${name} created`));
  console.log(`  ${green('✓')} empty dataset at ${dim(path)}`);
  console.log(`  ${green('✓')} worksheet at ${dim(worksheet)} (example rows included)`);
  console.log(`\n${bold('What happens next')}`);
  console.log('  1. Fill in the worksheet with your ingredients and recipes.');
  console.log(`     ${dim('npx tsx scripts/import.ts worksheet.txt')}`);
  console.log('  2. Feed in supplier invoices.');
  console.log(`     ${dim('npx tsx scripts/ingest.ts <invoice file>')}`);
  console.log('  3. Open the app and work through "Needs a person".');
  console.log(`     ${dim('npm run dev')}`);
  console.log(`\n${yellow('Expect this:')} every ingredient starts UNREVIEWED, so no dish can`);
  console.log('print an allergen declaration until somebody checks it against a');
  console.log('supplier specification. That is deliberate. An empty allergen list');
  console.log('that nobody has verified is the one output this system will not produce.');
}

main().catch((error: unknown) => {
  console.error(red(error instanceof Error ? error.message : String(error)));
  process.exit(1);
});
