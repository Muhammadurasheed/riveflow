import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const FRONTEND_DIR = resolve(__dirname, '..');
const ASSETS_DIR = resolve(FRONTEND_DIR, '..', 'assets');
const OUT_DIR = resolve(FRONTEND_DIR, 'public', 'images');
const MANIFEST_PATH = resolve(FRONTEND_DIR, 'src', 'lib', 'images.ts');

const ASSET_SPECS = [
  {
    key: 'i1HeroDesktop',
    src: 'images/I1_landing_hero.jfif',
    slug: 'i1-hero-desktop',
    width: 1600,
    height: 900,
    alt: 'Friends settling a shared payment together.',
  },
  {
    key: 'i1HeroMobile',
    src: 'images/I1_landing_hero.jfif',
    slug: 'i1-hero-mobile',
    width: 1080,
    height: 1350,
    alt: 'Friends settling a shared payment together.',
  },
  {
    key: 'k1FintechStage1',
    src: 'images/K1_kora_style_fintech_showcase-1.jfif',
    slug: 'k1-fintech-stage-1',
    width: 1600,
    height: 1200,
    alt: 'Abstract river-teal fintech architecture backdrop.',
  },
  {
    key: 'k1FintechStage2',
    src: 'images/K1_kora_style_fintech_showcase-2.jfif',
    slug: 'k1-fintech-stage-2',
    width: 1600,
    height: 900,
    alt: 'Converging payment streams into one shared vessel.',
  },
  {
    key: 'i2aSplit',
    src: 'illustrations/I2a_split_illustration.jfif',
    slug: 'i2a-split',
    width: 800,
    height: 800,
    alt: 'One payment stream dividing evenly into three equal vessels.',
  },
  {
    key: 'i2bPool',
    src: 'illustrations/I2b_pool_illustration.jfif',
    slug: 'i2b-pool',
    width: 800,
    height: 800,
    alt: 'Many small streams converging into one shared vessel.',
  },
  {
    key: 'i2cRotation',
    src: 'illustrations/I2c_rotation_illustration.jfif',
    slug: 'i2c-rotation',
    width: 800,
    height: 800,
    alt: 'A circular ribbon passing water evenly from one vessel to the next.',
  },
  {
    key: 'i3ReceiptBackdrop',
    src: 'images/I3_receipt_trust_backdrop.jfif',
    slug: 'i3-receipt-backdrop',
    width: 1200,
    height: 900,
    alt: 'Tactile blank receipt paper with an embossed teal verification seal.',
  },
  {
    key: 'i4aHowCreate',
    src: 'illustrations/I4a_how_it_works_create.jfif',
    slug: 'i4a-how-create',
    width: 640,
    height: 640,
    alt: 'Minimal illustration of creating a new payment vessel.',
  },
  {
    key: 'i4bHowShare',
    src: 'illustrations/I4b_how_it_works_share.jfif',
    slug: 'i4b-how-share',
    width: 640,
    height: 640,
    alt: 'A flowing ribbon branching outward from one phone to many contributors.',
  },
  {
    key: 'i4cHowTrack',
    src: 'illustrations/I4c_how_it_works_track.jfif',
    slug: 'i4c-how-track',
    width: 640,
    height: 640,
    alt: 'A filled payment vessel with a verified check mark.',
  },
  {
    key: 'i5CoverSchool',
    src: 'images/I5_cover_school_fees.jfif',
    slug: 'i5-cover-school',
    width: 1280,
    height: 720,
    alt: 'Neatly arranged school notebooks, a pencil, and a folded uniform collar on a sunlit desk.',
  },
  {
    key: 'i6CoverMedical',
    src: 'images/I6_cover_medical.jfif',
    slug: 'i6-cover-medical',
    width: 1280,
    height: 720,
    alt: 'A calm, sunlit hospital corridor with a quiet wooden bench.',
  },
  {
    key: 'i7CoverRent',
    src: 'images/I7_cover_rent_and_bills.jfif',
    slug: 'i7-cover-rent',
    width: 1280,
    height: 720,
    alt: 'House keys resting beside a small potted plant and a folded paper on a wooden table.',
  },
  {
    key: 'i8CoverEvent',
    src: 'images/I8_cover_event.jfif',
    slug: 'i8-cover-event',
    width: 1280,
    height: 720,
    alt: 'Hands carefully arranging wrapped gift boxes and coordinated festive fabric swatches.',
  },
  {
    key: 'i9CoverCommunity',
    src: 'images/I9_cover_community.jfif',
    slug: 'i9-cover-community',
    width: 1280,
    height: 720,
    alt: 'Adults gathered in an open-air neighbourhood meeting under a large tree at golden hour.',
  },
  {
    key: 'i10CoverFamily',
    src: 'images/I10_cover_family.jfif',
    slug: 'i10-cover-family',
    width: 1280,
    height: 720,
    alt: 'Warm hands passing a ceramic serving bowl across a sunlit family table.',
  },
  {
    key: 'i11CoverGroupPurchase',
    src: 'images/I11_cover_group_purchase.jfif',
    slug: 'i11-cover-group-purchase',
    width: 1280,
    height: 720,
    alt: 'Neatly stacked unbranded burlap sacks and grocery cartons in a bright tidy store.',
  },
  {
    key: 'i12CoverOther',
    src: 'images/I12_cover_other_emergency.jfif',
    slug: 'i12-cover-other',
    width: 1280,
    height: 720,
    alt: 'Calm sunrise light breaking softly over quiet Lagos rooftops through morning mist.',
  },
  {
    key: 'i13OgBackdrop',
    src: 'images/I13_og_card_backdrop.jfif',
    slug: 'i13-og-backdrop',
    width: 1200,
    height: 630,
    emitPng: true,
    alt: 'Abstract flowing deep-teal water ribbons with subtle caustic light.',
  },
  {
    key: 'i14FlyerWarm',
    src: 'images/I14_flyer_bg_warm_paper.jfif',
    slug: 'i14-flyer-warm',
    width: 1080,
    height: 1920,
    emitPng: true,
    alt: 'Warm paper texture with subtle river-teal corner ripples.',
  },
  {
    key: 'i15FlyerDeep',
    src: 'images/I15_flyer_bg_deep_river.jfif',
    slug: 'i15-flyer-deep',
    width: 1080,
    height: 1920,
    emitPng: true,
    alt: 'Deep river-teal gradient backdrop with calm aqua edge highlights.',
  },
  {
    key: 'i16FlyerBright',
    src: 'images/I16_flyer_bg_bright_aqua.jfif',
    slug: 'i16-flyer-bright',
    width: 1080,
    height: 1920,
    emitPng: true,
    alt: 'Bright mist-teal backdrop with soft white water-foam ribbons.',
  },
  {
    key: 'i17CertificateFrame',
    src: 'images/I17_certificate_frame.jfif',
    slug: 'i17-certificate-frame',
    width: 1240,
    height: 1754,
    emitPng: true,
    alt: 'Delicate teal wave guilloche border framing blank archival paper.',
  },
  {
    key: 'e1EmptyFlows',
    src: 'illustrations/E1_empty_no_flows.jfif',
    slug: 'e1-empty-flows',
    width: 800,
    height: 600,
    alt: 'An empty glass vessel waiting beside a gentle pouring water ribbon.',
  },
  {
    key: 'e2EmptyContributors',
    src: 'illustrations/E2_empty_no_contributors.jfif',
    slug: 'e2-empty-contributors',
    width: 800,
    height: 600,
    alt: 'A calm pool of water with one gentle concentric ripple.',
  },
  {
    key: 'e3EmptyPayouts',
    src: 'illustrations/E3_empty_no_payouts.jfif',
    slug: 'e3-empty-payouts',
    width: 800,
    height: 600,
    alt: 'A serene filled vessel with a neatly closed release valve.',
  },
  {
    key: 'e4EmptyUpdates',
    src: 'illustrations/E4_empty_no_updates.jfif',
    slug: 'e4-empty-updates',
    width: 800,
    height: 600,
    alt: 'A minimal paper boat resting peacefully on still aqua water.',
  },
  {
    key: 'e5Error404',
    src: 'illustrations/E5_error_404.jfif',
    slug: 'e5-404',
    width: 800,
    height: 600,
    alt: 'A calm water ribbon ending beside a blank minimalist signpost.',
  },
  {
    key: 'e6Offline',
    src: 'illustrations/E6_state_offline.jfif',
    slug: 'e6-offline',
    width: 800,
    height: 600,
    alt: 'Two calm water ribbons pausing gently opposite each other across a small gap.',
  },
];

async function run() {
  mkdirSync(OUT_DIR, { recursive: true });
  const manifest = {};

  for (const spec of ASSET_SPECS) {
    const inputPath = join(ASSETS_DIR, spec.src);
    if (!existsSync(inputPath)) {
      throw new Error(`Missing source asset: ${inputPath}`);
    }

    const base = sharp(inputPath)
      .rotate()
      .resize(spec.width, spec.height, { fit: 'cover', position: 'centre' });

    const webpPath = join(OUT_DIR, `${spec.slug}.webp`);
    const avifPath = join(OUT_DIR, `${spec.slug}.avif`);

    await base.clone().webp({ quality: 82 }).toFile(webpPath);
    await base.clone().avif({ quality: 60 }).toFile(avifPath);

    if (spec.emitPng) {
      await base.clone().png({ compressionLevel: 9 }).toFile(join(OUT_DIR, `${spec.slug}.png`));
    }

    const blurBuf = await sharp(inputPath)
      .rotate()
      .resize(24, Math.max(12, Math.round((24 * spec.height) / spec.width)), { fit: 'cover' })
      .webp({ quality: 45 })
      .toBuffer();

    manifest[spec.key] = {
      src: `/images/${spec.slug}.webp`,
      avifSrc: `/images/${spec.slug}.avif`,
      ...(spec.emitPng ? { pngSrc: `/images/${spec.slug}.png` } : {}),
      width: spec.width,
      height: spec.height,
      alt: spec.alt,
      blurDataURL: `data:image/webp;base64,${blurBuf.toString('base64')}`,
    };
  }

  const output = `// Auto-generated by scripts/optimize-assets.mjs — do not edit manually.\nexport const RIVEFLOW_IMAGES = ${JSON.stringify(manifest, null, 2)} as const;\n\nexport type RiveFlowImageKey = keyof typeof RIVEFLOW_IMAGES;\n`;
  writeFileSync(MANIFEST_PATH, output, 'utf8');
  console.log(`Processed ${ASSET_SPECS.length} assets into ${OUT_DIR}`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
