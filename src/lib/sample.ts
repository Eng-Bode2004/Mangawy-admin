// Sample data for modules that have no backend API yet. Deterministic (seeded),
// so the numbers stay the same between reloads. Titles are invented.

function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}
const r = rng(20261216);
const int = (min: number, max: number) => Math.floor(min + r() * (max - min + 1));
const pick = <T,>(a: readonly T[]) => a[Math.floor(r() * a.length)];
const DAY = 86400000;
const daysAgo = (n: number) => new Date(Date.now() - n * DAY).toISOString();

export const GENRES = ['Action', 'Adventure', 'Comedy', 'Drama', 'Fantasy', 'Isekai', 'Mecha', 'Mystery', 'Romance', 'Sci-Fi', 'Slice of Life', 'Sports', 'Supernatural', 'Thriller'] as const;
const STUDIOS = ['Studio Kitsune', 'Neon Frame', 'Hoshi Works', 'Blue Lantern', 'Akatsuki Pictures', 'Moonbeam'];
const PUBLISHERS = ['Shonen Spark', 'Kodama Press', 'Yume Comics', 'Hikari Books', 'Ink Dragon'];

export interface Title {
  id: string;
  kind: 'anime' | 'manga';
  title: string;
  titleAr: string;
  studio: string;
  genres: string[];
  year: number;
  episodes: number;
  status: 'ONGOING' | 'COMPLETED' | 'DRAFT' | 'SCHEDULED';
  rating: number;
  views: number;
  favorites: number;
  featured: boolean;
  ageRating: 'G' | 'PG-13' | 'R-17';
  updatedAt: string;
}

const A_NAMES = [
  ['Crimson Horizon', 'الأفق القرمزي'], ['Blade of the Silent Moon', 'نصل القمر الصامت'], ['Neon Ronin 2099', 'رونين النيون ٢٠٩٩'], ['Spirit Courier', 'ساعي الأرواح'],
  ['Tokyo Arcade Kings', 'ملوك أركيد طوكيو'], ['The Last Summoner', 'آخر المستدعين'], ['Steel Petals', 'بتلات الفولاذ'], ['Cafe at World’s End', 'مقهى نهاية العالم'],
  ['Starfall Academy', 'أكاديمية سقوط النجوم'], ['Ghost Signal', 'إشارة الشبح'], ['Dragon Rail', 'سكة التنين'], ['Kitsune Detective', 'المحقق كيتسوني'],
  ['Orbit Strikers', 'مهاجمو المدار'], ['Ashen Crown', 'التاج الرمادي'],
] as const;
const M_NAMES = [
  ['Ink & Thunder', 'حبر ورعد'], ['Paper Samurai', 'ساموراي الورق'], ['Moonlit Bakery', 'مخبز ضوء القمر'], ['Abyss Diver', 'غواص الهاوية'], ['Red Lotus Gang', 'عصابة اللوتس الأحمر'],
  ['Clockwork Heart', 'قلب الساعة'], ['Sky Whale Express', 'قطار الحوت الطائر'], ['Hero Rental Inc.', 'شركة تأجير الأبطال'], ['Silent Library', 'المكتبة الصامتة'],
  ['Pixel Knight', 'فارس البكسل'], ['Tidebreaker', 'كاسر المد'], ['Wolf of Cairo', 'ذئب القاهرة'],
] as const;

function titles(kind: 'anime' | 'manga', names: readonly (readonly [string, string])[]): Title[] {
  return names.map(([title, titleAr], i) => ({
    id: `${kind}-${i + 1}`,
    kind,
    title,
    titleAr,
    studio: kind === 'anime' ? pick(STUDIOS) : pick(PUBLISHERS),
    genres: [...new Set([pick(GENRES), pick(GENRES), pick(GENRES)])].slice(0, int(1, 3)),
    year: int(2014, 2026),
    episodes: kind === 'anime' ? int(12, 64) : int(20, 240),
    status: pick(['ONGOING', 'ONGOING', 'COMPLETED', 'COMPLETED', 'DRAFT', 'SCHEDULED'] as const),
    rating: Math.round((6.5 + r() * 3.3) * 10) / 10,
    views: int(8_000, 2_400_000),
    favorites: int(300, 120_000),
    featured: r() > 0.7,
    ageRating: pick(['G', 'PG-13', 'PG-13', 'R-17'] as const),
    updatedAt: daysAgo(int(0, 60)),
  }));
}

const anime = titles('anime', A_NAMES);
const manga = titles('manga', M_NAMES);

const CHAR_NAMES = ['Akira Tenma', 'Yuki Hoshino', 'Ren Kagami', 'Mira Solace', 'Kaito Ryuu', 'Hana Shirogane', 'Sora Ito', 'Noor El-Sayed', 'Jin Arashi', 'Aoi Minase', 'Rei Kurogane', 'Layla Amari'];
export const characters = CHAR_NAMES.map((name, i) => {
  const t = pick([...anime, ...manga]);
  return {
    id: `char-${i + 1}`,
    name,
    title: t.title,
    role: pick(['Protagonist', 'Rival', 'Mentor', 'Villain', 'Support'] as const),
    voiceActor: pick(['Mei Tanaka', 'Hiro Sato', 'Karim Fawzy', 'Aya Mori', 'Ken Ota', 'Sara Nabil']),
    popularity: int(1200, 98000),
    trend: Array.from({ length: 12 }, () => int(10, 100)),
  };
});

export const revenue = Array.from({ length: 30 }, (_, i) => {
  const base = 18000 + i * 260;
  return {
    date: new Date(Date.now() - (29 - i) * DAY).toISOString().slice(5, 10),
    revenue: Math.round(base + r() * 9000),
    subs: int(40, 140),
    churn: int(3, 20),
  };
});

export const plans = [
  { id: 'free', name: 'Free', nameAr: 'مجاني', price: 0, subscribers: 182_400, features: ['Ads', '480p', '5 manga chapters / day'], active: true },
  { id: 'otaku', name: 'Otaku', nameAr: 'أوتاكو', price: 79, subscribers: 21_350, features: ['No ads', '1080p', 'Unlimited manga', 'Mawy AI basic'], active: true },
  { id: 'legend', name: 'Legend', nameAr: 'أسطورة', price: 149, subscribers: 6_920, features: ['Everything in Otaku', '4K', 'Offline downloads', 'Mawy AI unlimited', 'Store discounts'], active: true },
  { id: 'family', name: 'Family', nameAr: 'عائلي', price: 229, subscribers: 1_480, features: ['5 profiles', 'Parental controls', 'Everything in Legend'], active: false },
];

const PEOPLE = ['ahmed_otaku', 'sara.reads', 'kenji_eg', 'mona_manga', 'yousef99', 'nour_anime', 'omar.sensei', 'laila_k', 'hazem_x', 'farida.moon', 'tarek_ninja', 'salma_chan'];
export const transactions = Array.from({ length: 24 }, (_, i) => ({
  id: `TX-${(902400 + i * 37).toString(36).toUpperCase()}`,
  user: pick(PEOPLE),
  plan: pick(['Otaku', 'Legend', 'Legend', 'Family']),
  amount: pick([79, 149, 149, 229]),
  method: pick(['Card', 'Fawry', 'Vodafone Cash', 'InstaPay', 'Apple Pay']),
  status: pick(['PAID', 'PAID', 'PAID', 'PAID', 'FAILED', 'REFUNDED'] as const),
  at: new Date(Date.now() - i * 3.3 * 3600000).toISOString(),
}));

export const coupons = [
  { code: 'RAMADAN26', discount: 30, uses: 1840, limit: 5000, expires: daysAgo(-40), active: true },
  { code: 'OTAKU50', discount: 50, uses: 412, limit: 500, expires: daysAgo(-6), active: true },
  { code: 'WELCOME', discount: 20, uses: 9312, limit: 0, expires: null, active: true },
  { code: 'SUMMER25', discount: 25, uses: 2200, limit: 2200, expires: daysAgo(90), active: false },
];

const REASONS = ['Spoilers without tag', 'Harassment', 'Spam links', 'Inappropriate image', 'Hate speech', 'Fake shop listing', 'Piracy link'];
export const reports = Array.from({ length: 16 }, (_, i) => ({
  id: `RP-${1040 + i}`,
  kind: pick(['Comment', 'Review', 'Post', 'Profile', 'Club'] as const),
  reason: pick(REASONS),
  excerpt: pick([
    'Episode 12 twist: the mentor was the villain all along!!',
    'Buy cheap coins at totally-legit-site dot com',
    'This series is trash and so are its fans',
    'Check my profile for the full chapter leak',
    'Honestly the best fight animation this season',
    'You people are all idiots',
  ]),
  reporter: pick(PEOPLE),
  author: pick(PEOPLE),
  reports: int(1, 24),
  aiScore: Math.round(r() * 100) / 100,
  status: i < 9 ? ('OPEN' as const) : pick(['RESOLVED', 'RESOLVED', 'REVIEW'] as const),
  at: new Date(Date.now() - i * 2.1 * 3600000).toISOString(),
}));

export const aiAgents = [
  { id: 'mawy-chat', name: 'Mawy Companion', desc: 'The chat character in the app (voice + text).', model: 'claude-sonnet-5-5', calls: 182_400, latency: 820, satisfaction: 94, enabled: true },
  { id: 'recommender', name: 'Recommendation Agent', desc: 'Personal “watch next / read next” picks.', model: 'claude-haiku-5-5', calls: 640_100, latency: 310, satisfaction: 88, enabled: true },
  { id: 'search', name: 'Smart Search', desc: 'Natural-language search in Arabic and English.', model: 'claude-haiku-5-5', calls: 402_900, latency: 280, satisfaction: 91, enabled: true },
  { id: 'translator', name: 'Translation Agent', desc: 'Subtitles and manga text into 5 languages.', model: 'claude-sonnet-5-5', calls: 58_200, latency: 1900, satisfaction: 86, enabled: true },
  { id: 'moderator', name: 'Moderation Agent', desc: 'Scores reports and flags toxic comments.', model: 'claude-haiku-5-5', calls: 211_700, latency: 240, satisfaction: 90, enabled: true },
  { id: 'summary', name: 'Recap Agent', desc: '“Previously on…” episode and chapter recaps.', model: 'claude-haiku-5-5', calls: 97_300, latency: 650, satisfaction: 92, enabled: true },
  { id: 'spoiler', name: 'Spoiler Guard', desc: 'Hides spoilers based on each user’s progress.', model: 'claude-haiku-5-5', calls: 154_800, latency: 200, satisfaction: 95, enabled: true },
  { id: 'quiz', name: 'Quiz Master', desc: 'Generates trivia for rankings and events.', model: 'claude-haiku-5-5', calls: 31_600, latency: 900, satisfaction: 84, enabled: false },
  { id: 'shop', name: 'Shop Assistant', desc: 'Matches store items to titles and characters.', model: 'claude-haiku-5-5', calls: 44_100, latency: 420, satisfaction: 87, enabled: true },
  { id: 'tagger', name: 'Content Tagger', desc: 'Tags new uploads with genres and warnings.', model: 'claude-haiku-5-5', calls: 12_900, latency: 1100, satisfaction: 89, enabled: true },
  { id: 'support', name: 'Support Agent', desc: 'Answers help-center questions.', model: 'claude-haiku-5-5', calls: 26_500, latency: 700, satisfaction: 82, enabled: true },
  { id: 'insights', name: 'Insights Agent', desc: 'Writes the weekly admin analytics digest.', model: 'claude-sonnet-5-5', calls: 52, latency: 14000, satisfaction: 97, enabled: true },
];

export const aiUsage = Array.from({ length: 14 }, (_, i) => ({
  date: new Date(Date.now() - (13 - i) * DAY).toISOString().slice(5, 10),
  requests: int(52000, 88000) + i * 900,
  tokens: int(9, 16) + i * 0.3,
  cost: Math.round(140 + r() * 60 + i * 4),
}));

export const campaigns = [
  { id: 'c1', name: 'New season drop: Crimson Horizon S2', channel: 'Push', audience: 'Watched S1', reach: 48200, openRate: 31, status: 'SENT' as const, at: daysAgo(2) },
  { id: 'c2', name: 'Ramadan offer: 30% off Legend', channel: 'Email', audience: 'Free users', reach: 152000, openRate: 24, status: 'SCHEDULED' as const, at: daysAgo(-3) },
  { id: 'c3', name: 'Manga Monday picks', channel: 'In-app', audience: 'All readers', reach: 96000, openRate: 0, status: 'DRAFT' as const, at: daysAgo(-7) },
  { id: 'c4', name: 'We miss you! 7 new episodes', channel: 'Push', audience: 'Inactive 14d', reach: 22100, openRate: 18, status: 'SENT' as const, at: daysAgo(9) },
];

export const curation = [
  { id: 'hero', name: 'Hero carousel', items: anime.filter((a) => a.featured).map((a) => a.title).slice(0, 4), visible: true },
  { id: 'trending', name: 'Trending now', items: [...anime].sort((a, b) => b.views - a.views).slice(0, 6).map((a) => a.title), visible: true },
  { id: 'new-ep', name: 'New episodes', items: anime.filter((a) => a.status === 'ONGOING').slice(0, 6).map((a) => a.title), visible: true },
  { id: 'manga-hot', name: 'Hot manga', items: [...manga].sort((a, b) => b.favorites - a.favorites).slice(0, 6).map((a) => a.title), visible: true },
  { id: 'egypt', name: 'Made for Egypt 🇪🇬', items: ['Wolf of Cairo', 'Cafe at World’s End', 'Hero Rental Inc.'], visible: true },
  { id: 'shop', name: 'Shop this anime', items: ['Figures', 'Hoodies', 'Posters'], visible: false },
];

export const analytics = {
  retention: ['Week 1', 'Week 2', 'Week 3', 'Week 4', 'Week 5', 'Week 6'].map((cohort, i) => ({
    cohort,
    values: Array.from({ length: 6 - i }, (_, w) => Math.round(100 * Math.pow(0.78 - i * 0.01, w))),
  })),
  funnel: [
    { step: 'Visited', value: 120000 },
    { step: 'Signed up', value: 41000 },
    { step: 'Watched / read', value: 33500 },
    { step: 'Came back D7', value: 17800 },
    { step: 'Subscribed', value: 3100 },
  ],
  genres: GENRES.map((g) => ({ genre: g, minutes: int(20, 220) * 1000 })).sort((a, b) => b.minutes - a.minutes),
  heatmap: ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'].map((day, d) => ({
    day,
    hours: Array.from({ length: 24 }, (_, h) => Math.round(Math.max(0, Math.sin(((h - 6) / 24) * Math.PI * 2 - 1.2) * 60 + 45 + (d >= 5 ? 20 : 0) + r() * 15))),
  })),
  devices: [
    { name: 'Android', value: 61 },
    { name: 'iOS', value: 22 },
    { name: 'Web', value: 13 },
    { name: 'TV', value: 4 },
  ],
  countries: [
    { country: 'Egypt', users: 142000 },
    { country: 'Saudi Arabia', users: 38000 },
    { country: 'UAE', users: 12500 },
    { country: 'Morocco', users: 9800 },
    { country: 'Jordan', users: 6100 },
  ],
};

export const featureFlags = [
  { key: 'mawy_voice', label: 'Mawy voice chat', desc: 'Talk to Mawy with your voice.', on: true, rollout: 100 },
  { key: 'watch_party', label: 'Watch parties', desc: 'Watch together with friends in sync.', on: true, rollout: 25 },
  { key: 'manga_vertical', label: 'Vertical (webtoon) reader', desc: 'Infinite scroll reader mode.', on: true, rollout: 100 },
  { key: 'shops_checkout', label: 'In-app shop checkout', desc: 'Buy from stores without leaving the app.', on: false, rollout: 0 },
  { key: 'ai_dub', label: 'AI Arabic dub (beta)', desc: 'Egyptian-Arabic AI dubbing for selected titles.', on: false, rollout: 5 },
  { key: 'rankings_v2', label: 'Competitive rankings v2', desc: 'Seasons, leagues and badges.', on: true, rollout: 50 },
];

export const apiKeys = [
  { id: 'k1', name: 'Mobile app (Android/iOS)', prefix: 'mgw_live_8f3a', scopes: ['public'], created: daysAgo(120), lastUsed: daysAgo(0) },
  { id: 'k2', name: 'Website', prefix: 'mgw_live_2c91', scopes: ['public'], created: daysAgo(80), lastUsed: daysAgo(0) },
  { id: 'k3', name: 'Shop partners webhook', prefix: 'mgw_live_d07e', scopes: ['shops:write'], created: daysAgo(30), lastUsed: daysAgo(3) },
];

export const backups = Array.from({ length: 6 }, (_, i) => ({ id: `bk-${i}`, at: daysAgo(i), sizeMb: 820 - i * 14, status: i === 3 ? ('FAILED' as const) : ('COMPLETED' as const), kind: i % 3 === 0 ? 'Full' : 'Incremental' }));

export const SAMPLE = { anime, manga, characters, revenue, plans, transactions, coupons, reports, aiAgents, aiUsage, campaigns, curation, analytics, featureFlags, apiKeys, backups };
